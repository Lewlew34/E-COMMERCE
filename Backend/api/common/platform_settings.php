<?php
declare(strict_types=1);
require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';
require_once dirname(__DIR__, 2) . '/core/platform_settings.php';

$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'GET') {
    $row = get_platform_settings();
    json_success([
        'configured' => (bool) $row['configured'],
        'platformName' => $row['platform_name'],
        'supportHotline' => $row['support_hotline'],
        'supportEmail' => $row['support_email'],
        'commissionRate' => (float) $row['commission_rate'],
        'maintenanceMode' => (bool) $row['maintenance_mode'],
        'allowCod' => (bool) $row['allow_cod'],
        'allowBank' => (bool) $row['allow_bank'],
        'allowCredit' => (bool) $row['allow_credit'],
        'showroom' => json_decode((string) ($row['showroom_json'] ?? ''), true),
    ]);
}
if ($method !== 'PUT') json_error('Phương thức không hỗ trợ.', 405);
require_admin();
$body = get_json_body();
$allowed = ['platformName', 'supportHotline', 'supportEmail', 'commissionRate', 'maintenanceMode', 'allowCod', 'allowBank', 'allowCredit', 'showroom'];
if (!$body || array_diff(array_keys($body), $allowed)) json_error('Cấu hình không hợp lệ.', 422);
$columns = [
    'platformName' => 'platform_name', 'supportHotline' => 'support_hotline', 'supportEmail' => 'support_email',
    'commissionRate' => 'commission_rate', 'maintenanceMode' => 'maintenance_mode', 'allowCod' => 'allow_cod',
    'allowBank' => 'allow_bank', 'allowCredit' => 'allow_credit', 'showroom' => 'showroom_json'
];
$values = [];
foreach ($body as $key => $value) {
    if (in_array($key, ['platformName', 'supportHotline', 'supportEmail'], true)) {
        if (!is_string($value) || trim($value) === '' || mb_strlen($value) > ($key === 'supportHotline' ? 50 : 255)) json_error('Thông tin liên hệ không hợp lệ.', 422);
        if ($key === 'supportEmail' && !filter_var($value, FILTER_VALIDATE_EMAIL)) json_error('Email hỗ trợ không hợp lệ.', 422);
        $value = trim($value);
    } elseif ($key === 'commissionRate') {
        if (!is_numeric($value) || (float) $value < 0 || (float) $value > 50) json_error('Hoa hồng phải từ 0 đến 50%.', 422);
    } elseif ($key === 'showroom') {
        if (!is_array($value)) json_error('Showroom không hợp lệ.', 422);
        foreach (['name', 'tag', 'address', 'phone', 'openHours'] as $field) {
            if (!is_string($value[$field] ?? null) || trim($value[$field]) === '') json_error('Thông tin showroom chưa đầy đủ.', 422);
        }
        foreach (['lat', 'lng'] as $field) {
            if (!is_numeric($value[$field] ?? null) || abs((float) $value[$field]) > ($field === 'lat' ? 90 : 180)) json_error('Tọa độ showroom không hợp lệ.', 422);
        }
        $value = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    } elseif (!is_bool($value)) json_error('Giá trị bật/tắt không hợp lệ.', 422);
    $values[$columns[$key]] = $value;
}
$assignments = implode(', ', array_map(static fn(string $column): string => "$column = :$column", array_keys($values)));
$stmt = get_db_connection()->prepare("UPDATE platform_settings SET $assignments WHERE id = 1");
$stmt->execute($values);
json_success(null, 'Đã lưu cấu hình.');
