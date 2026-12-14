<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';

$customer = require_customer();
$userId = $customer['id'];
$pdo = get_db_connection();
$method = $_SERVER['REQUEST_METHOD'];
header('Cache-Control: no-store');

// Lưu địa chỉ mặc định của tài khoản, tuần tự hóa các lần lưu đồng thời.
if ($method === 'PUT') {
    $body = get_json_body();
    $fields = [];
    foreach (['recipientName', 'phone', 'addressLine', 'ward', 'district', 'city'] as $field) {
        if (isset($body[$field]) && !is_string($body[$field])) {
            json_error('Thông tin địa chỉ không hợp lệ.', 422);
        }
        $fields[$field] = trim((string) ($body[$field] ?? ''));
    }
    if ($fields['recipientName'] === '' || $fields['addressLine'] === '' || $fields['city'] === '' || $fields['district'] === '') {
        json_error('Vui lòng nhập tên người nhận, địa chỉ, tỉnh/thành phố và quận/huyện.', 422);
    }
    if (!preg_match('/^0\d{9,10}$/', $fields['phone'])) {
        json_error('Số điện thoại phải có 10–11 chữ số và bắt đầu bằng 0.', 422);
    }
    foreach ($fields as $field => $value) {
        $limit = in_array($field, ['ward', 'district', 'city'], true) ? 100 : 255;
        if (mb_strlen($value) > $limit) {
            json_error('Thông tin địa chỉ vượt quá độ dài cho phép.', 422);
        }
    }
    try {
        $pdo->beginTransaction();
        $lock = $pdo->prepare('SELECT id FROM users WHERE id = :id FOR UPDATE');
        $lock->execute(['id' => $userId]);
        $find = $pdo->prepare('SELECT id FROM user_addresses WHERE user_id = :user_id AND is_default = 1 ORDER BY id DESC LIMIT 1 FOR UPDATE');
        $find->execute(['user_id' => $userId]);
        $id = $find->fetchColumn();
        $pdo->prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = :user_id')->execute(['user_id' => $userId]);
        $params = [
            'user_id' => $userId, 'name' => $fields['recipientName'], 'phone' => $fields['phone'],
            'address' => $fields['addressLine'], 'ward' => $fields['ward'],
            'district' => $fields['district'], 'city' => $fields['city'],
        ];
        if ($id !== false) {
            $params['id'] = (int) $id;
            $stmt = $pdo->prepare('UPDATE user_addresses SET recipient_name = :name, phone = :phone, address_line = :address, ward = :ward, district = :district, city = :city, is_default = 1 WHERE id = :id AND user_id = :user_id');
        } else {
            $stmt = $pdo->prepare('INSERT INTO user_addresses (user_id, recipient_name, phone, address_line, ward, district, city, is_default) VALUES (:user_id, :name, :phone, :address, :ward, :district, :city, 1)');
        }
        $stmt->execute($params);
        $id = $id === false ? (int) $pdo->lastInsertId() : (int) $id;
        $pdo->commit();
        json_success(['id' => $id], 'Đã lưu địa chỉ mặc định.');
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) { $pdo->rollBack(); }
        error_log($error->getMessage());
        json_error('Không thể lưu địa chỉ. Vui lòng thử lại.', 500);
    }
}

// LẤY DANH SÁCH ĐỊA CHỈ
if ($method === 'GET') {
    $stmt = $pdo->prepare(
        'SELECT id, user_id, recipient_name, phone, address_line, ward, district, city, is_default
         FROM user_addresses WHERE user_id = :user_id ORDER BY is_default DESC, id DESC'
    );
    $stmt->execute(['user_id' => $userId]);
    $addresses = array_map(static fn($r) => [
        'id' => (int) $r['id'],
        'userId' => (int) $r['user_id'],
        'recipientName' => $r['recipient_name'],
        'phone' => $r['phone'],
        'addressLine' => $r['address_line'],
        'ward' => $r['ward'] ?? '',
        'district' => $r['district'] ?? '',
        'city' => $r['city'],
        'isDefault' => (bool) $r['is_default'],
    ], $stmt->fetchAll());

    json_success($addresses);
}

// THÊM ĐỊA CHỈ MỚI
if ($method === 'POST') {
    $body = get_json_body();
    $recipientName = trim((string) ($body['recipientName'] ?? ''));
    $phone = trim((string) ($body['phone'] ?? ''));
    $addressLine = trim((string) ($body['addressLine'] ?? ''));
    $ward = trim((string) ($body['ward'] ?? ''));
    $district = trim((string) ($body['district'] ?? ''));
    $city = trim((string) ($body['city'] ?? ''));
    $isDefault = !empty($body['isDefault']) ? 1 : 0;

    if ($recipientName === '' || $phone === '' || $addressLine === '' || $city === '') {
        json_error('Vui lòng điền đủ tên, số điện thoại, số nhà/đường và tỉnh/thành phố.', 422);
    }

    try {
        $pdo->beginTransaction();
        $lock = $pdo->prepare('SELECT id FROM users WHERE id = :id FOR UPDATE');
        $lock->execute(['id' => $userId]);
        if ($isDefault === 1) {
            $pdo->prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = :user_id')
                ->execute(['user_id' => $userId]);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO user_addresses (user_id, recipient_name, phone, address_line, ward, district, city, is_default)
             VALUES (:user_id, :recipient_name, :phone, :address_line, :ward, :district, :city, :is_default)'
        );
        $stmt->execute([
            'user_id' => $userId,
            'recipient_name' => $recipientName,
            'phone' => $phone,
            'address_line' => $addressLine,
            'ward' => $ward ?: null,
            'district' => $district ?: null,
            'city' => $city,
            'is_default' => $isDefault,
        ]);

        $id = (int) $pdo->lastInsertId();
        $pdo->commit();
        json_success(['id' => $id], 'Đã thêm địa chỉ mới.', 201);
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) { $pdo->rollBack(); }
        error_log($error->getMessage());
        json_error('Không thể thêm địa chỉ. Vui lòng thử lại.', 500);
    }
}

// XÓA ĐỊA CHỈ
if ($method === 'DELETE') {
    $id = require_positive_int($_GET['id'] ?? null, 'ID địa chỉ');
    $stmt = $pdo->prepare('DELETE FROM user_addresses WHERE id = :id AND user_id = :user_id');
    $stmt->execute(['id' => $id, 'user_id' => $userId]);
    json_success(null, 'Đã xóa địa chỉ.');
}

json_error('Phương thức không hỗ trợ.', 405);
