<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';
require_once dirname(__DIR__, 2) . '/core/cart_service.php';
require_once dirname(__DIR__, 2) . '/core/coupon_service.php';

$pdo = get_db_connection();
$action = $_GET['action'] ?? 'list';
$method = $_SERVER['REQUEST_METHOD'];
$rawBody = get_json_body();
if (!is_array($rawBody)) {
    $rawBody = [];
}

/**
 * Bảng giá phí vận chuyển chuẩn theo phương thức giao hàng (FR-61).
 */
function get_shipping_rates(): array
{
    return [
        'economy'       => 18000.0,
        'standard'      => 28000.0,
        'express'       => 38000.0,
        'instant'       => 55000.0,
        'same_day'      => 45000.0,
        'next_day'      => 35000.0,
        'scheduled'     => 32000.0,
        'international' => 180000.0,
    ];
}

function normalize_shipping_method(?string $raw): string
{
    $val = strtolower(trim((string) $raw));
    if ($val === '' || $val === 'tiêu chuẩn' || $val === 'tieu chuan') {
        return 'standard';
    }
    if ($val === 'nhanh' || $val === 'fast') {
        return 'express';
    }
    if ($val === 'tiết kiệm' || $val === 'tiet kiem') {
        return 'economy';
    }
    if ($val === 'hỏa tốc' || $val === 'hoa toc') {
        return 'instant';
    }
    if ($val === 'trong ngày' || $val === 'trong ngay' || $val === 'sameday') {
        return 'same_day';
    }
    if ($val === 'ngày hôm sau' || $val === 'ngay hom sau' || $val === 'nextday') {
        return 'next_day';
    }
    if ($val === 'theo lịch hẹn' || $val === 'theo lich hen') {
        return 'scheduled';
    }
    if ($val === 'quốc tế' || $val === 'quoc te') {
        return 'international';
    }
    return $val;
}

/**
 * Tính phí vận chuyển hợp lý phía server (không tin giá do client gửi lên,
 * không đụng vào bảng kho seller_warehouses).
 */
function resolve_shipping_fee(
    array $rawBody,
    string $shippingMethod,
    array $shippingRates,
    float $subtotal
): float {
    $sameCity = filter_var($rawBody['sameCityAsShop'] ?? false, FILTER_VALIDATE_BOOLEAN);
    $sameRegion = filter_var($rawBody['sameRegionAsShop'] ?? false, FILTER_VALIDATE_BOOLEAN);

    if ($shippingMethod === 'instant' && !$sameCity) {
        json_error('Hỏa tốc (1 - 4 giờ) chỉ áp dụng khi địa chỉ nhận cùng thành phố với kho.', 422);
    }
    if ($shippingMethod === 'same_day' && !$sameCity) {
        json_error('Giao trong ngày chỉ áp dụng khi địa chỉ nhận cùng thành phố với kho.', 422);
    }
    if ($shippingMethod === 'next_day' && !$sameCity && !$sameRegion) {
        json_error('Giao ngày hôm sau chỉ áp dụng cho tuyến nội thành hoặc cùng khu vực.', 422);
    }
    if ($shippingMethod === 'international' && $subtotal < 500000) {
        json_error('Giao hàng quốc tế áp dụng cho đơn từ 500.000đ trở lên.', 422);
    }

    $rawDistance = $rawBody['distanceKm'] ?? ($rawBody['distance_km'] ?? null);
    $distanceKm = is_numeric($rawDistance)
        ? max(0.5, min((float) $rawDistance, $sameCity ? 35.0 : 1800.0))
        : ($sameCity ? 8.0 : 1200.0);

    $rawHour = $rawBody['orderHour'] ?? ($rawBody['order_hour'] ?? (int) date('G'));
    $hour = is_numeric($rawHour) ? max(0, min(23, (int) $rawHour)) : (int) date('G');
    $isPeak = ($hour >= 7 && $hour < 9) || ($hour >= 16 && $hour <= 20) || ($hour >= 21 || $hour < 6);

    $baseRate = (float) ($shippingRates[$shippingMethod] ?? 28000.0);

    if ($shippingMethod === 'instant') {
        $kmPart = min($distanceKm, 25.0) * 3000.0;
        $peak = $isPeak ? 12000.0 : 0.0;
        return (float) (round(min(180000.0, max($baseRate, $baseRate + $kmPart + $peak)) / 1000) * 1000);
    }

    if ($shippingMethod === 'same_day') {
        $kmPart = min($distanceKm, 30.0) * 2000.0;
        $peak = $isPeak ? 8000.0 : 0.0;
        return (float) (round(min(150000.0, max($baseRate, $baseRate + $kmPart + $peak)) / 1000) * 1000);
    }

    if ($shippingMethod === 'international') {
        return 180000.0;
    }

    $routeBase = $sameCity ? 18000.0 : ($sameRegion ? 32000.0 : 48000.0);
    $delta = match ($shippingMethod) {
        'economy'   => -6000.0,
        'standard'  => 0.0,
        'scheduled' => 4000.0,
        'next_day'  => 8000.0,
        'express'   => 14000.0,
        default     => 0.0,
    };
    $peak = ($isPeak && $shippingMethod !== 'economy') ? 5000.0 : 0.0;
    $fee = min(220000.0, max(12000.0, $routeBase + $delta + $peak));

    return (float) (round($fee / 1000) * 1000);
}

/**
 * Chuẩn hóa trạng thái đơn hàng về các giá trị chuẩn của hệ thống:
 * 'pending' | 'confirmed' | 'shipping' | 'delivered' | 'cancelled'
 */
function normalize_order_status_value(?string $rawStatus, string $fallback = 'pending'): string
{
    $val = strtolower(trim((string) $rawStatus));
    if ($val === '') {
        return $fallback;
    }

    if (
        str_contains($val, 'cancel') ||
        str_contains($val, 'hủy') ||
        str_contains($val, 'fail') ||
        str_contains($val, 'reject') ||
        str_contains($val, 'từ chối')
    ) {
        return 'cancelled';
    }

    if (
        str_contains($val, 'deliver') ||
        str_contains($val, 'hoàn tất') ||
        str_contains($val, 'giao thành công') ||
        str_contains($val, 'completed')
    ) {
        return 'delivered';
    }

    if (
        str_contains($val, 'ship') ||
        str_contains($val, 'giao') ||
        str_contains($val, 'vận chuyển') ||
        str_contains($val, 'bưu tá') ||
        str_contains($val, 'out_for_delivery')
    ) {
        return 'shipping';
    }

    if (
        str_contains($val, 'confirm') ||
        str_contains($val, 'approv') ||
        str_contains($val, 'accept') ||
        str_contains($val, 'duyệt') ||
        str_contains($val, 'xác nhận')
    ) {
        if (!str_contains($val, 'chờ') && !str_contains($val, 'pending') && !str_contains($val, 'unconfirmed')) {
            return 'confirmed';
        }
    }

    return $fallback;
}

/**
 * Lấy trạng thái mới nhất từ bảng seller_order_status cho một order_id nếu bảng tồn tại.
 */
function resolve_effective_order_status(PDO $pdo, int $orderId, ?string $baseOrderStatus): string
{
    $baseNormalized = normalize_order_status_value($baseOrderStatus, 'pending');
    if ($baseNormalized === 'cancelled') {
        return 'cancelled';
    }

    try {
        $stmt = $pdo->prepare(
            'SELECT status FROM seller_order_status WHERE order_id = :order_id ORDER BY id DESC LIMIT 1'
        );
        $stmt->execute(['order_id' => $orderId]);
        $row = $stmt->fetch();
        if ($row && !empty($row['status'])) {
            $sellerNormalized = normalize_order_status_value((string) $row['status'], $baseNormalized);
            if ($sellerNormalized !== 'pending') {
                return $sellerNormalized;
            }
        }
    } catch (\Throwable $e) {
        // Bỏ qua nếu cấu trúc bảng seller_order_status khác hoặc không tồn tại
    }

    return $baseNormalized;
}

$customer = require_customer();
$userId = $customer['id'];
$customerStatus = $pdo->prepare('SELECT role, status FROM users WHERE id = :id LIMIT 1');
$customerStatus->execute(['id' => $userId]);
$customerRecord = $customerStatus->fetch();
if (!$customerRecord || $customerRecord['role'] !== 'customer' || $customerRecord['status'] !== 'active') {
    json_error('Tài khoản khách hàng hiện không hoạt động.', 403);
}

// 1. TẠO ĐƠN HÀNG (CHECKOUT)
if ($action === 'create' && $method === 'POST') {
    $items = $rawBody['items'] ?? null;
    $address = $rawBody['shippingAddress'] ?? null;
    $paymentMethod = strtoupper(trim((string) ($rawBody['paymentMethod'] ?? '')));
    $shippingMethod = normalize_shipping_method(
        (string) ($rawBody['shippingMethod'] ?? ($rawBody['shipping_method'] ?? 'standard'))
    );
    $shippingRates = get_shipping_rates();

    if (!array_key_exists($shippingMethod, $shippingRates)) {
        json_error('Phương thức vận chuyển không hợp lệ.', 422);
    }

    if ($paymentMethod === 'VNPAY') {
        $paymentMethod = 'BANK_TRANSFER';
    } elseif ($paymentMethod === 'PAYPAL' || $paymentMethod === 'PAYPAL_SANDBOX') {
        $paymentMethod = 'CREDIT_CARD';
    }

    $platformSettings = get_platform_settings();
    $allowedPayment = [
        'COD' => (bool) $platformSettings['allow_cod'],
        'BANK_TRANSFER' => (bool) $platformSettings['allow_bank'],
        'CREDIT_CARD' => (bool) $platformSettings['allow_credit'],
    ];
    if (!($allowedPayment[$paymentMethod] ?? false)) json_error('Phương thức thanh toán hiện không được hỗ trợ.', 422);

    if (!is_array($items) || count($items) === 0 || !is_array($address)
        || !in_array($paymentMethod, ['COD', 'BANK_TRANSFER', 'CREDIT_CARD'], true)) {
        json_error('Thông tin giỏ hàng, địa chỉ nhận hàng hoặc phương thức thanh toán không hợp lệ.', 422);
    }

    foreach (['recipientName', 'phone', 'addressLine', 'city'] as $requiredField) {
        if (trim((string) ($address[$requiredField] ?? '')) === '') {
            json_error('Địa chỉ nhận hàng chưa đầy đủ các thông tin bắt buộc.', 422);
        }
    }

    $hasLatitude = isset($address['lat']) && $address['lat'] !== '';
    $hasLongitude = isset($address['lng']) && $address['lng'] !== '';
    if ($hasLatitude !== $hasLongitude) {
        json_error('Tọa độ địa chỉ cần có đủ cả vĩ độ và kinh độ.', 422);
    }
    $latitude = $hasLatitude ? filter_var($address['lat'], FILTER_VALIDATE_FLOAT) : null;
    $longitude = $hasLongitude ? filter_var($address['lng'], FILTER_VALIDATE_FLOAT) : null;
    if ($hasLatitude && ($latitude === false || $longitude === false
        || $latitude < -90 || $latitude > 90 || $longitude < -180 || $longitude > 180)) {
        json_error('Tọa độ địa chỉ không hợp lệ.', 422);
    }

    $quantitiesByVariant = [];
    foreach ($items as $item) {
        if (!is_array($item)) {
            json_error('Thông tin sản phẩm trong đơn hàng không hợp lệ.', 422);
        }
        $variantId = filter_var($item['variantId'] ?? ($item['variant_id'] ?? null), FILTER_VALIDATE_INT);
        $quantity = filter_var($item['quantity'] ?? null, FILTER_VALIDATE_INT);
        if ($variantId === false || $variantId < 1 || $quantity === false || $quantity < 1) {
            json_error('Sản phẩm hoặc số lượng đặt mua không hợp lệ.', 422);
        }
        $currentQuantity = $quantitiesByVariant[$variantId] ?? 0;
        if ($quantity > PHP_INT_MAX - $currentQuantity) {
            json_error('Tổng số lượng sản phẩm vượt giới hạn cho phép.', 422);
        }
        $quantitiesByVariant[$variantId] = $currentQuantity + $quantity;
    }
    $items = array_map(
        static fn(int $variantId, int $quantity): array => ['variantId' => $variantId, 'quantity' => $quantity],
        array_keys($quantitiesByVariant),
        array_values($quantitiesByVariant)
    );

    $pdo->beginTransaction();
    $lines = [];
    $subtotal = 0.0;

    $select = $pdo->prepare(
        'SELECT v.id AS variant_id, v.price, v.stock_quantity, v.attributes,
                p.id AS product_id, p.name, p.status, p.seller_id, seller.status AS seller_status,
                COALESCE((
                  SELECT fsi.flash_sale_price FROM flash_sale_items fsi
                  JOIN flash_sales fs ON fs.id = fsi.flash_sale_id
                  WHERE fsi.variant_id = v.id AND NOW() BETWEEN fs.start_time AND fs.end_time
                    AND fsi.sold_count < fsi.stock_limit
                  ORDER BY fs.start_time DESC LIMIT 1
                ), v.price) AS effective_price
         FROM product_variants v JOIN products p ON p.id = v.product_id
         LEFT JOIN users seller ON seller.id = p.seller_id
         WHERE v.id = :variant_id FOR UPDATE'
    );

    foreach ($items as $item) {
        $rawVariantId = $item['variantId'] ?? ($item['variant_id'] ?? null);
        $variantId = filter_var($rawVariantId, FILTER_VALIDATE_INT);
        $quantity = filter_var($item['quantity'] ?? null, FILTER_VALIDATE_INT);
        if ($variantId === false || $variantId < 1 || $quantity === false || $quantity < 1) {
            $pdo->rollBack();
            json_error('Sản phẩm hoặc số lượng đặt mua không hợp lệ.', 422);
        }

        $select->execute(['variant_id' => $variantId]);
        $variant = $select->fetch();
        if (!$variant || $variant['status'] !== 'published'
            || ($variant['seller_id'] !== null && $variant['seller_status'] !== 'active')) {
            $pdo->rollBack();
            json_error('Một sản phẩm trong đơn không còn khả dụng.', 409);
        }

        if ((int) $variant['stock_quantity'] < $quantity) {
            $pdo->rollBack();
            json_error('Tồn kho không đủ cho sản phẩm "' . $variant['name'] . '".', 409);
        }

        $unitPrice = (float) $variant['effective_price'];
        $lineTotal = $unitPrice * $quantity;
        $subtotal += $lineTotal;
        $attributes = json_decode((string) $variant['attributes'], true);

        $lines[] = [
            'variant_id' => (int) $variant['variant_id'],
            'seller_id' => $variant['seller_id'] === null ? null : (int) $variant['seller_id'],
            'name' => $variant['name'],
            'attributes' => json_encode(is_array($attributes) ? $attributes : [], JSON_UNESCAPED_UNICODE),
            'price' => $unitPrice,
            'quantity' => $quantity,
            'total' => $lineTotal,
            'previous_stock' => (int) $variant['stock_quantity'],
            'new_stock' => (int) $variant['stock_quantity'] - $quantity,
        ];
    }

    $shippingFee = resolve_shipping_fee($rawBody, $shippingMethod, $shippingRates, $subtotal);
    $requestedCode = coupon_code((string) ($rawBody['couponCode'] ?? ''));
    $coupon = null;
    $discountAmount = 0.0;
    if ($requestedCode !== '') {
        $couponStmt = $pdo->prepare('SELECT * FROM coupons WHERE code = :code FOR UPDATE');
        $couponStmt->execute(['code' => $requestedCode]);
        $coupon = $couponStmt->fetch();
        if (!$coupon) {
            $pdo->rollBack();
            json_error('Mã giảm giá không tồn tại.', 422);
        }
        $evaluation = evaluate_coupon($coupon, $lines, coupon_usage_count($pdo, (int) $coupon['id']), (string) $pdo->query('SELECT NOW()')->fetchColumn());
        if ($evaluation['reason'] !== null) {
            $pdo->rollBack();
            json_error($evaluation['reason'], 422);
        }
        $discountAmount = $evaluation['discount'];
    }
    $finalAmount = max(0.0, $subtotal + $shippingFee - $discountAmount);
    $orderCode = 'ORD-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
    $addressSnapshot = [
        'recipientName' => trim((string) $address['recipientName']),
        'phone' => trim((string) $address['phone']),
        'addressLine' => trim((string) $address['addressLine']),
        'ward' => trim((string) ($address['ward'] ?? '')),
        'district' => trim((string) ($address['district'] ?? '')),
        'city' => trim((string) $address['city']),
    ];
    if ($hasLatitude) {
        $addressSnapshot['lat'] = (float) $latitude;
        $addressSnapshot['lng'] = (float) $longitude;
    }

    $insertOrder = $pdo->prepare(
        'INSERT INTO orders (user_id, order_code, total_amount, shipping_fee, shipping_method, discount_amount, coupon_code, final_amount,
                             payment_status, order_status, shipping_address_snapshot)
         VALUES (:user_id, :order_code, :total_amount, :shipping_fee, :shipping_method, :discount_amount, :coupon_code, :final_amount,
                 "pending", "pending", :address)'
    );
    $insertOrder->execute([
        'user_id' => $userId,
        'order_code' => $orderCode,
        'total_amount' => $subtotal,
        'shipping_fee' => $shippingFee,
        'shipping_method' => $shippingMethod,
        'discount_amount' => $discountAmount,
        'coupon_code' => $coupon ? $requestedCode : null,
        'final_amount' => $finalAmount,
        'address' => json_encode($addressSnapshot, JSON_UNESCAPED_UNICODE),
    ]);
    $orderId = (int) $pdo->lastInsertId();
    if ($coupon) {
        $pdo->prepare('INSERT INTO coupon_usages (coupon_id, order_id, user_id, discount_amount) VALUES (:coupon_id, :order_id, :user_id, :discount)')
            ->execute(['coupon_id' => $coupon['id'], 'order_id' => $orderId, 'user_id' => $userId, 'discount' => $discountAmount]);
    }

    $insertItem = $pdo->prepare(
        'INSERT INTO order_items (order_id, variant_id, seller_id, product_name_snapshot,
                                  variant_attributes_snapshot, price, quantity, total_price)
         VALUES (:order_id, :variant_id, :seller_id, :name, :attributes, :price, :quantity, :total)'
    );
    $updateStock = $pdo->prepare('UPDATE product_variants SET stock_quantity = :stock WHERE id = :variant_id');
    $insertLog = $pdo->prepare(
        'INSERT INTO inventory_logs (variant_id, type, quantity_changed, previous_stock, new_stock, reference_id, created_by)
         VALUES (:variant_id, "order_deduct", :quantity_changed, :previous_stock, :new_stock, :reference_id, :created_by)'
    );
    $insertPayment = $pdo->prepare(
        'INSERT INTO payments (order_id, payment_method, amount, status) VALUES (:order_id, :method, :amount, "pending")'
    );

    foreach ($lines as $line) {
        $insertItem->execute([
            'order_id' => $orderId,
            'variant_id' => $line['variant_id'],
            'seller_id' => $line['seller_id'],
            'name' => $line['name'],
            'attributes' => $line['attributes'],
            'price' => $line['price'],
            'quantity' => $line['quantity'],
            'total' => $line['total'],
        ]);
        $updateStock->execute(['stock' => $line['new_stock'], 'variant_id' => $line['variant_id']]);
        $insertLog->execute([
            'variant_id' => $line['variant_id'],
            'quantity_changed' => -$line['quantity'],
            'previous_stock' => $line['previous_stock'],
            'new_stock' => $line['new_stock'],
            'reference_id' => $orderCode,
            'created_by' => $userId,
        ]);
    }
    $insertPayment->execute([
        'order_id' => $orderId,
        'method' => $paymentMethod,
        'amount' => $finalAmount,
    ]);

    if ($paymentMethod === 'COD') {
        remove_order_quantities_from_cart($pdo, $userId, $orderId);
    }

    $pdo->commit();

    json_response([
        'status' => 'success',
        'data' => [
            'id' => $orderId,
            'orderCode' => $orderCode,
            'totalAmount' => $subtotal,
            'shippingMethod' => $shippingMethod,
            'shippingFee' => $shippingFee,
            'discountAmount' => $discountAmount,
            'couponCode' => $coupon ? $requestedCode : null,
            'finalAmount' => $finalAmount,
            'paymentStatus' => 'pending',
            'orderStatus' => 'pending',
            'paymentMethod' => $paymentMethod,
            'shippingAddressSnapshot' => $addressSnapshot,
            'items' => array_map(static fn(array $line, int $index): array => [
                'id' => $index + 1,
                'orderId' => $orderId,
                'variantId' => $line['variant_id'],
                'productNameSnapshot' => $line['name'],
                'variantAttributesSnapshot' => json_decode($line['attributes'], true),
                'price' => $line['price'],
                'quantity' => $line['quantity'],
                'totalPrice' => $line['total'],
            ], $lines, array_keys($lines)),
        ],
    ], 201);
}

// 2. LẤY DANH SÁCH ĐƠN HÀNG CỦA KHÁCH HÀNG (MY ORDERS)
if (in_array($action, ['list', 'detail'], true) && $method === 'GET') {
    $stmt = $pdo->prepare(
        'SELECT o.id, o.user_id, o.order_code, o.total_amount, o.shipping_fee, o.shipping_method, o.final_amount,
                COALESCE(NULLIF(pay.status, ""), o.payment_status) AS payment_status,
                o.payment_status AS order_payment_status,
                o.order_status, o.shipping_address_snapshot, o.created_at, o.updated_at,
                pay.payment_method, pay.transaction_id, pay.paid_at
         FROM orders o
         LEFT JOIN payments pay ON pay.id = (
             SELECT p2.id FROM payments p2 WHERE p2.order_id = o.id ORDER BY p2.id DESC LIMIT 1
         )
         WHERE o.user_id = :user_id AND (0 = :detail_id OR o.id = :order_id)
         ORDER BY o.id DESC, o.created_at DESC'
    );
    $detailId = $action === 'detail' ? max(1, (int) ($_GET['id'] ?? 0)) : 0;
    $stmt->execute(['user_id' => $userId, 'detail_id' => $detailId, 'order_id' => $detailId]);
    $orders = [];

    $itemStmt = $pdo->prepare(
        'SELECT oi.id, oi.variant_id, oi.product_name_snapshot, oi.variant_attributes_snapshot,
                oi.price, oi.quantity, oi.total_price, pv.image
         FROM order_items oi
         LEFT JOIN product_variants pv ON pv.id = oi.variant_id
         WHERE oi.order_id = :order_id'
    );

    foreach ($stmt->fetchAll() as $row) {
        if ($action === 'detail' && (int) $row['id'] !== (int) ($_GET['id'] ?? 0)) { continue; }
        $orderRowId = (int) $row['id'];
        $itemStmt->execute(['order_id' => $orderRowId]);
        $address = json_decode((string) $row['shipping_address_snapshot'], true);
        $effectivePaymentStatus = ($row['order_payment_status'] === 'paid' || $row['payment_status'] === 'paid')
            ? 'paid'
            : ($row['payment_status'] ?: 'pending');
        $effectiveOrderStatus = resolve_effective_order_status($pdo, $orderRowId, (string) ($row['order_status'] ?? 'pending'));

        $orders[] = [
            'id' => $orderRowId,
            'userId' => (int) $row['user_id'],
            'orderCode' => $row['order_code'],
            'totalAmount' => (float) $row['total_amount'],
            'shippingMethod' => (string) ($row['shipping_method'] ?? 'standard'),
            'shippingFee' => (float) $row['shipping_fee'],
            'finalAmount' => (float) $row['final_amount'],
            'paymentStatus' => $effectivePaymentStatus,
            'orderStatus' => $effectiveOrderStatus,
            'paymentMethod' => $row['payment_method'] ?? 'COD',
            'transactionId' => $row['transaction_id'] ?? null,
            'paidAt' => $row['paid_at'] ?? null,
            'shippingAddressSnapshot' => is_array($address) ? $address : [],
            'items' => array_map(static function (array $item) use ($orderRowId): array {
                $attr = json_decode((string) $item['variant_attributes_snapshot'], true);
                return [
                    'id' => (int) $item['id'],
                    'orderId' => $orderRowId,
                    'variantId' => (int) $item['variant_id'],
                    'productNameSnapshot' => $item['product_name_snapshot'],
                    'variantAttributesSnapshot' => is_array($attr) ? $attr : [],
                    'price' => (float) $item['price'],
                    'quantity' => (int) $item['quantity'],
                    'totalPrice' => (float) $item['total_price'],
                    'image' => $item['image'] ?? '',
                ];
            }, $itemStmt->fetchAll()),
            'createdAt' => $row['created_at'],
            'updatedAt' => $row['updated_at'],
        ];
    }

    if ($action === 'detail') {
        if (!$orders) { json_error('Không tìm thấy đơn hàng của bạn.', 404); }
        $shipments = $pdo->prepare('SELECT sos.status, sos.tracking_number AS trackingNumber, u.shop_name AS shopName FROM seller_order_status sos LEFT JOIN users u ON u.id = sos.seller_id WHERE sos.order_id = :id');
        $shipments->execute(['id' => $orders[0]['id']]);
        $orders[0]['shipments'] = $shipments->fetchAll();
        json_success($orders[0]);
    }
    json_success($orders);
}

// 3. KHÁCH HÀNG TỰ HỦY ĐƠN HÀNG (CANCEL ORDER)
if ($action === 'cancel' && $method === 'POST') {
    $orderId = require_positive_int($_GET['id'] ?? null, 'ID đơn hàng');

    $pdo->beginTransaction();
    $stmt = $pdo->prepare(
        'SELECT id, order_code, order_status, payment_status FROM orders WHERE id = :id AND user_id = :user_id FOR UPDATE'
    );
    $stmt->execute(['id' => $orderId, 'user_id' => $userId]);
    $order = $stmt->fetch();

    if (!$order) {
        $pdo->rollBack();
        json_error('Không tìm thấy đơn hàng của bạn.', 404);
    }

    $currentEffectiveStatus = resolve_effective_order_status($pdo, $orderId, (string) ($order['order_status'] ?? 'pending'));
    if ($currentEffectiveStatus !== 'pending') {
        $pdo->rollBack();
        json_error('Đơn hàng đã được xác nhận hoặc đang vận chuyển nên không thể tự hủy.', 409);
    }
    if ($order['payment_status'] === 'paid') {
        $pdo->rollBack();
        json_error('Đơn hàng đã thanh toán; vui lòng liên hệ hỗ trợ để xử lý hủy và hoàn tiền.', 409);
    }

    $pdo->prepare('UPDATE orders SET order_status = "cancelled", updated_at = NOW() WHERE id = :id')
        ->execute(['id' => $orderId]);

    try {
        $pdo->prepare('UPDATE seller_order_status SET status = "cancelled" WHERE order_id = :order_id')
            ->execute(['order_id' => $orderId]);
    } catch (\Throwable $e) {
        // Bỏ qua nếu bảng seller_order_status không có cột/bản ghi tương ứng
    }

    $itemsStmt = $pdo->prepare(
        'SELECT oi.variant_id, oi.quantity, pv.stock_quantity
         FROM order_items oi
         JOIN product_variants pv ON pv.id = oi.variant_id
         WHERE oi.order_id = :order_id FOR UPDATE'
    );
    $itemsStmt->execute(['order_id' => $orderId]);

    foreach ($itemsStmt->fetchAll() as $item) {
        $prevStock = (int) $item['stock_quantity'];
        $restoredStock = $prevStock + (int) $item['quantity'];

        $pdo->prepare('UPDATE product_variants SET stock_quantity = :stock WHERE id = :variant_id')
            ->execute(['stock' => $restoredStock, 'variant_id' => (int) $item['variant_id']]);

        $pdo->prepare(
            'INSERT INTO inventory_logs (variant_id, type, quantity_changed, previous_stock, new_stock, reference_id, created_by)
             VALUES (:variant_id, "return", :quantity, :previous_stock, :new_stock, :reference_id, :created_by)'
        )->execute([
            'variant_id' => (int) $item['variant_id'],
            'quantity' => (int) $item['quantity'],
            'previous_stock' => $prevStock,
            'new_stock' => $restoredStock,
            'reference_id' => $order['order_code'],
            'created_by' => $userId,
        ]);
    }

    $pdo->commit();
    json_success(null, 'Hủy đơn hàng thành công và đã hoàn lại tồn kho.');
}

// 4. XÓA ĐƠN HÀNG CỦA KHÁCH HÀNG (DELETE ORDER)
if ($action === 'delete' && $method === 'POST') {
    $rawId = $_GET['id'] ?? ($rawBody['id'] ?? ($rawBody['orderId'] ?? null));
    $orderId = filter_var($rawId, FILTER_VALIDATE_INT);
    if ($orderId === false || $orderId < 1) {
        json_error('ID đơn hàng không hợp lệ.', 422);
    }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            'SELECT id, order_code, order_status FROM orders WHERE id = :id AND user_id = :user_id FOR UPDATE'
        );
        $stmt->execute(['id' => $orderId, 'user_id' => $userId]);
        $order = $stmt->fetch();

        if (!$order) {
            $pdo->rollBack();
            json_error('Không tìm thấy đơn hàng của bạn.', 404);
        }

        $effectiveStatus = resolve_effective_order_status($pdo, (int) $orderId, (string) ($order['order_status'] ?? 'pending'));
        if ($effectiveStatus !== 'cancelled') {
            $itemsStmt = $pdo->prepare(
                'SELECT oi.variant_id, oi.quantity, pv.stock_quantity
                 FROM order_items oi
                 JOIN product_variants pv ON pv.id = oi.variant_id
                 WHERE oi.order_id = :order_id FOR UPDATE'
            );
            $itemsStmt->execute(['order_id' => $orderId]);

            foreach ($itemsStmt->fetchAll() as $item) {
                $prevStock = (int) $item['stock_quantity'];
                $restoredStock = $prevStock + (int) $item['quantity'];

                $pdo->prepare('UPDATE product_variants SET stock_quantity = :stock WHERE id = :variant_id')
                    ->execute(['stock' => $restoredStock, 'variant_id' => (int) $item['variant_id']]);

                $pdo->prepare(
                    'INSERT INTO inventory_logs (variant_id, type, quantity_changed, previous_stock, new_stock, reference_id, created_by)
                     VALUES (:variant_id, "return", :quantity, :previous_stock, :new_stock, :reference_id, :created_by)'
                )->execute([
                    'variant_id' => (int) $item['variant_id'],
                    'quantity' => (int) $item['quantity'],
                    'previous_stock' => $prevStock,
                    'new_stock' => $restoredStock,
                    'reference_id' => $order['order_code'],
                    'created_by' => $userId,
                ]);
            }
        }

        try {
            $pdo->prepare('DELETE FROM seller_order_status WHERE order_id = :order_id')
                ->execute(['order_id' => $orderId]);
        } catch (\Throwable $e) {
            // Bỏ qua nếu bảng không tồn tại
        }

        try {
            $pdo->prepare('DELETE FROM payments WHERE order_id = :order_id')
                ->execute(['order_id' => $orderId]);
        } catch (\Throwable $e) {
            // Bỏ qua nếu bảng không có ràng buộc này
        }

        $pdo->prepare('DELETE FROM coupon_usages WHERE order_id = :order_id')
            ->execute(['order_id' => $orderId]);
        $pdo->prepare('DELETE FROM order_items WHERE order_id = :order_id')
            ->execute(['order_id' => $orderId]);

        $pdo->prepare('DELETE FROM orders WHERE id = :id AND user_id = :user_id')
            ->execute(['id' => $orderId, 'user_id' => $userId]);

        $pdo->commit();
        json_success(null, 'Đã xóa đơn hàng thành công.');
    } catch (\Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_error('Không thể xóa đơn hàng: ' . $e->getMessage(), 500);
    }
}

json_error('Hành động không hợp lệ.', 404);
