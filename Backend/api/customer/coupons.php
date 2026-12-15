<?php
declare(strict_types=1);
require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';
require_once dirname(__DIR__, 2) . '/core/coupon_service.php';

$customer = require_customer();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Phương thức không hỗ trợ.', 405);
$body = get_json_body();
$items = $body['items'] ?? null;
if (!is_array($items) || !$items) json_error('Giỏ hàng đang trống.', 422);
$pdo = get_db_connection();
$databaseNow = (string) $pdo->query('SELECT NOW()')->fetchColumn();
$lines = coupon_lines_for_quote($pdo, $items);
$subtotal = array_sum(array_column($lines, 'total'));
$shippingFee = $subtotal >= 500000 ? 0 : 30000;
$stmt = $pdo->query('SELECT c.*, u.shop_name FROM coupons c LEFT JOIN users u ON u.id = c.seller_id
  WHERE c.is_active = 1 AND c.starts_at <= NOW() AND c.ends_at >= NOW() ORDER BY c.id DESC');
$coupons = $stmt->fetchAll();
$code = coupon_code((string) ($body['couponCode'] ?? ''));
if ($code !== '' && !in_array($code, array_column($coupons, 'code'), true)) {
    $lookup = $pdo->prepare('SELECT c.*, u.shop_name FROM coupons c LEFT JOIN users u ON u.id = c.seller_id WHERE c.code = :code');
    $lookup->execute(['code' => $code]);
    $coupon = $lookup->fetch();
    if (!$coupon) json_error('Mã giảm giá không tồn tại.', 422);
    $coupons[] = $coupon;
}
$result = [];
foreach ($coupons as $coupon) {
    $evaluation = evaluate_coupon($coupon, $lines, coupon_usage_count($pdo, (int) $coupon['id']), $databaseNow);
    $result[] = [
        'code' => $coupon['code'], 'ownerType' => $coupon['owner_type'],
        'shopName' => $coupon['shop_name'], 'discountType' => $coupon['discount_type'],
        'discountValue' => (float) $coupon['discount_value'],
        'maxDiscount' => $coupon['max_discount'] === null ? null : (float) $coupon['max_discount'],
        'minSubtotal' => (float) $coupon['min_subtotal'],
        'eligibleSubtotal' => $evaluation['eligibleSubtotal'],
        'discount' => $evaluation['discount'], 'reason' => $evaluation['reason'],
        'usable' => $evaluation['reason'] === null,
    ];
}
$selected = $code === '' ? null : current(array_filter($result, static fn(array $item): bool => $item['code'] === $code));
json_success(['subtotal' => $subtotal, 'shippingFee' => $shippingFee, 'coupons' => $result, 'selected' => $selected ?: null]);
