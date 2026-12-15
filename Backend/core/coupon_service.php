<?php
declare(strict_types=1);

function coupon_code(string $code): string
{
    return strtoupper(trim($code));
}

/** @return array{eligibleSubtotal:float,discount:float,reason:?string} */
function evaluate_coupon(array $coupon, array $lines, int $usageCount, ?string $databaseNow = null): array
{
    $now = $databaseNow ?? date('Y-m-d H:i:s');
    $eligible = 0.0;
    foreach ($lines as $line) {
        if ($coupon['owner_type'] === 'admin' || (int) ($line['seller_id'] ?? 0) === (int) $coupon['seller_id']) {
            $eligible += (float) $line['total'];
        }
    }
    $reason = null;
    if (!(bool) $coupon['is_active']) $reason = 'Mã đã ngừng áp dụng.';
    elseif ((string) $coupon['starts_at'] > $now) $reason = 'Mã chưa đến thời gian sử dụng.';
    elseif ((string) $coupon['ends_at'] < $now) $reason = 'Mã đã hết hạn.';
    elseif ($usageCount >= (int) $coupon['usage_limit']) $reason = 'Mã đã hết lượt sử dụng.';
    elseif ($eligible <= 0) $reason = 'Giỏ hàng không có sản phẩm thuộc phạm vi của mã.';
    elseif ($eligible < (float) $coupon['min_subtotal']) {
        $missing = number_format((float) $coupon['min_subtotal'] - $eligible, 0, ',', '.');
        $reason = "Cần mua thêm {$missing} đ sản phẩm đủ điều kiện.";
    }
    $discount = 0.0;
    if ($reason === null) {
        $discount = $coupon['discount_type'] === 'percent'
            ? $eligible * (float) $coupon['discount_value'] / 100
            : (float) $coupon['discount_value'];
        if ($coupon['discount_type'] === 'percent' && $coupon['max_discount'] !== null) {
            $discount = min($discount, (float) $coupon['max_discount']);
        }
        $discount = round(min($eligible, $discount), 0);
    }
    return ['eligibleSubtotal' => $eligible, 'discount' => $discount, 'reason' => $reason];
}

function coupon_usage_count(PDO $pdo, int $couponId): int
{
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM coupon_usages cu JOIN orders o ON o.id = cu.order_id
      WHERE cu.coupon_id = :id AND o.order_status <> "cancelled" AND o.payment_status NOT IN ("failed", "refunded")');
    $stmt->execute(['id' => $couponId]);
    return (int) $stmt->fetchColumn();
}

function coupon_lines_for_quote(PDO $pdo, array $items): array
{
    $stmt = $pdo->prepare('SELECT p.seller_id, v.price, COALESCE((
      SELECT fsi.flash_sale_price FROM flash_sale_items fsi JOIN flash_sales fs ON fs.id = fsi.flash_sale_id
      WHERE fsi.variant_id = v.id AND NOW() BETWEEN fs.start_time AND fs.end_time
        AND fsi.sold_count < fsi.stock_limit ORDER BY fs.start_time DESC LIMIT 1
    ), v.price) effective_price
      FROM product_variants v JOIN products p ON p.id = v.product_id
      LEFT JOIN users seller ON seller.id = p.seller_id
      WHERE v.id = :id AND p.status = "published" AND (p.seller_id IS NULL OR seller.status = "active")');
    $lines = [];
    foreach ($items as $item) {
        $id = filter_var($item['variantId'] ?? null, FILTER_VALIDATE_INT);
        $qty = filter_var($item['quantity'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || $id < 1 || $qty === false || $qty < 1) json_error('Sản phẩm trong giỏ không hợp lệ.', 422);
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();
        if (!$row) json_error('Một sản phẩm không còn khả dụng.', 409);
        $lines[] = ['seller_id' => $row['seller_id'], 'total' => (float) $row['effective_price'] * $qty];
    }
    return $lines;
}
