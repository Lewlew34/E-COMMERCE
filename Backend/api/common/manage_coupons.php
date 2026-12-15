<?php
declare(strict_types=1);
require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';
require_once dirname(__DIR__, 2) . '/core/coupon_service.php';

$auth = require_auth();
$pdo = get_db_connection();
$identity = $pdo->prepare('SELECT role, status FROM users WHERE id = :id');
$identity->execute(['id' => $auth['id']]);
$actor = $identity->fetch();
if (!$actor || $actor['status'] !== 'active' || !in_array($actor['role'], ['admin', 'seller', 'staff'], true)) json_error('Không có quyền quản lý voucher.', 403);
$isAdmin = $actor['role'] === 'admin';
$ownerType = $isAdmin ? 'admin' : 'seller';
$sellerId = $isAdmin ? null : (int) $auth['id'];
$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? require_positive_int($_GET['id'], 'ID voucher') : null;

if ($method === 'GET') {
    $stmt = $pdo->prepare('SELECT c.*, (SELECT COUNT(*) FROM coupon_usages cu JOIN orders o ON o.id = cu.order_id
      WHERE cu.coupon_id = c.id AND o.order_status <> "cancelled" AND o.payment_status NOT IN ("failed", "refunded")) usage_count
      FROM coupons c WHERE c.owner_type = :owner_type AND (c.seller_id <=> :seller_id) ORDER BY c.id DESC');
    $stmt->execute(['owner_type' => $ownerType, 'seller_id' => $sellerId]);
    json_success($stmt->fetchAll());
}

if (!in_array($method, ['POST', 'PATCH', 'DELETE'], true)) json_error('Phương thức không hỗ trợ.', 405);
if ($method !== 'POST') {
    if ($id === null) json_error('Thiếu ID voucher.', 422);
    $owned = $pdo->prepare('SELECT * FROM coupons WHERE id = :id AND owner_type = :owner_type AND (seller_id <=> :seller_id)');
    $owned->execute(['id' => $id, 'owner_type' => $ownerType, 'seller_id' => $sellerId]);
    $existing = $owned->fetch();
    if (!$existing) json_error('Không tìm thấy voucher thuộc quyền quản lý.', 404);
}
if ($method === 'DELETE') {
    $pdo->prepare('UPDATE coupons SET is_active = 0 WHERE id = :id')->execute(['id' => $id]);
    json_success(null, 'Đã ngừng áp dụng voucher.');
}

$body = get_json_body();
$code = coupon_code((string) ($body['code'] ?? ($existing['code'] ?? '')));
$type = (string) ($body['discountType'] ?? ($existing['discount_type'] ?? ''));
$value = filter_var($body['discountValue'] ?? ($existing['discount_value'] ?? null), FILTER_VALIDATE_FLOAT);
$minimum = filter_var($body['minSubtotal'] ?? ($existing['min_subtotal'] ?? 0), FILTER_VALIDATE_FLOAT);
$limit = filter_var($body['usageLimit'] ?? ($existing['usage_limit'] ?? null), FILTER_VALIDATE_INT);
$maxRaw = $body['maxDiscount'] ?? ($existing['max_discount'] ?? null);
$max = $maxRaw === null || $maxRaw === '' ? null : filter_var($maxRaw, FILTER_VALIDATE_FLOAT);
$start = (string) ($body['startsAt'] ?? ($existing['starts_at'] ?? ''));
$end = (string) ($body['endsAt'] ?? ($existing['ends_at'] ?? ''));
$active = $body['isActive'] ?? ($existing['is_active'] ?? true);
if (!preg_match('/^[A-Z0-9_-]{3,40}$/', $code) || !in_array($type, ['percent', 'fixed'], true)
    || $value === false || $value <= 0 || ($type === 'percent' && $value > 100)
    || $minimum === false || $minimum < 0 || $limit === false || $limit < 1
    || $max === false || ($max !== null && $max <= 0) || ($type === 'fixed' && $max !== null)
    || strtotime($start) === false || strtotime($end) === false || strtotime($end) <= strtotime($start)
    || !is_bool($active)) json_error('Thông tin voucher không hợp lệ.', 422);
try {
    if ($method === 'POST') {
        $stmt = $pdo->prepare('INSERT INTO coupons (code, owner_type, seller_id, discount_type, discount_value, max_discount, min_subtotal, usage_limit, starts_at, ends_at, is_active)
          VALUES (:code, :owner_type, :seller_id, :type, :value, :max, :minimum, :usage_limit, :starts_at, :ends_at, :active)');
    } else {
        $stmt = $pdo->prepare('UPDATE coupons SET code=:code, discount_type=:type, discount_value=:value, max_discount=:max,
          min_subtotal=:minimum, usage_limit=:usage_limit, starts_at=:starts_at, ends_at=:ends_at, is_active=:active WHERE id=:id');
    }
    $params = ['code' => $code, 'type' => $type, 'value' => $value, 'max' => $max,
      'minimum' => $minimum, 'usage_limit' => $limit, 'starts_at' => $start,
      'ends_at' => $end, 'active' => $active ? 1 : 0];
    if ($method === 'POST') { $params['owner_type'] = $ownerType; $params['seller_id'] = $sellerId; }
    else $params['id'] = $id;
    $stmt->execute($params);
    json_success(['id' => $method === 'POST' ? (int) $pdo->lastInsertId() : $id], 'Đã lưu voucher.');
} catch (PDOException $e) {
    if ($e->getCode() === '23000') json_error('Mã voucher đã tồn tại.', 409);
    throw $e;
}
