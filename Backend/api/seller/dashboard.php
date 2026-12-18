<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';

$seller = require_seller();
$sellerId = $seller['id'];
$pdo = get_db_connection();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_error('Phương thức yêu cầu không hợp lệ.', 405);
}

$days = max(1, min(365, (int) ($_GET['days'] ?? 30)));

$summary = $pdo->prepare(
    'SELECT
       COUNT(DISTINCT p.id) AS product_count,
       (SELECT COALESCE(SUM(stock_variant.stock_quantity), 0)
        FROM products stock_product
        JOIN product_variants stock_variant ON stock_variant.product_id = stock_product.id
        WHERE stock_product.seller_id = :seller_id_stock
          AND stock_product.status = "published") AS stock_count,
       COUNT(DISTINCT CASE WHEN v.stock_quantity <= 5 THEN p.id END) AS low_stock_count,
       (SELECT COUNT(DISTINCT oi2.order_id) FROM order_items oi2 JOIN orders o2 ON o2.id = oi2.order_id
        WHERE oi2.seller_id = :seller_id_orders AND o2.created_at >= DATE_SUB(CURDATE(), INTERVAL ' . $days . ' DAY)) AS order_count,
       (SELECT COUNT(DISTINCT oi2.order_id) FROM order_items oi2 JOIN orders o2 ON o2.id = oi2.order_id
        LEFT JOIN seller_order_status sos2 ON sos2.order_id = o2.id AND sos2.seller_id = oi2.seller_id
        WHERE oi2.seller_id = :seller_id_pending AND o2.created_at >= DATE_SUB(CURDATE(), INTERVAL ' . $days . ' DAY)
        AND COALESCE(sos2.status, o2.order_status) = "pending") AS pending_count,
       (SELECT COUNT(DISTINCT oi2.order_id) FROM order_items oi2 JOIN orders o2 ON o2.id = oi2.order_id
        LEFT JOIN seller_order_status sos2 ON sos2.order_id = o2.id AND sos2.seller_id = oi2.seller_id
        WHERE oi2.seller_id = :seller_id_confirmed AND o2.created_at >= DATE_SUB(CURDATE(), INTERVAL ' . $days . ' DAY)
        AND COALESCE(sos2.status, o2.order_status) = "confirmed") AS confirmed_count,
       (SELECT COUNT(DISTINCT oi2.order_id) FROM order_items oi2 JOIN orders o2 ON o2.id = oi2.order_id
        LEFT JOIN seller_order_status sos2 ON sos2.order_id = o2.id AND sos2.seller_id = oi2.seller_id
        WHERE oi2.seller_id = :seller_id_shipping AND o2.created_at >= DATE_SUB(CURDATE(), INTERVAL ' . $days . ' DAY)
        AND COALESCE(sos2.status, o2.order_status) = "shipping") AS shipping_count,
       (SELECT COUNT(DISTINCT oi2.order_id) FROM order_items oi2 JOIN orders o2 ON o2.id = oi2.order_id
        LEFT JOIN seller_order_status sos2 ON sos2.order_id = o2.id AND sos2.seller_id = oi2.seller_id
        WHERE oi2.seller_id = :seller_id_delivered AND o2.created_at >= DATE_SUB(CURDATE(), INTERVAL ' . $days . ' DAY)
        AND COALESCE(sos2.status, o2.order_status) = "delivered") AS delivered_count,
       (SELECT COALESCE(SUM(oi2.total_price), 0) FROM order_items oi2 JOIN orders o2 ON o2.id = oi2.order_id
        LEFT JOIN seller_order_status sos2 ON sos2.order_id = o2.id AND sos2.seller_id = oi2.seller_id
        WHERE oi2.seller_id = :seller_id_revenue AND o2.created_at >= DATE_SUB(CURDATE(), INTERVAL ' . $days . ' DAY)
        AND COALESCE(sos2.status, o2.order_status) = "delivered"
        AND o2.payment_status NOT IN ("failed", "refunded")) AS revenue
     FROM products p
     LEFT JOIN product_variants v ON v.product_id = p.id
     WHERE p.seller_id = :seller_id AND p.status = "published"'
);
$summary->bindValue(':seller_id', $sellerId, PDO::PARAM_INT);
$summary->bindValue(':seller_id_stock', $sellerId, PDO::PARAM_INT);
foreach (['seller_id_orders', 'seller_id_pending', 'seller_id_confirmed', 'seller_id_shipping', 'seller_id_delivered', 'seller_id_revenue'] as $parameter) {
    $summary->bindValue(':' . $parameter, $sellerId, PDO::PARAM_INT);
}
$summary->execute();
$metrics = $summary->fetch() ?: [];

$top = $pdo->prepare(
    'SELECT p.id, p.name, v.sku, SUM(oi.quantity) AS sold_count,
            SUM(oi.total_price) AS revenue, v.stock_quantity
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN product_variants v ON v.id = oi.variant_id
     JOIN products p ON p.id = v.product_id
     WHERE oi.seller_id = :seller_id AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL ' . $days . ' DAY)
       AND COALESCE((SELECT sos.status FROM seller_order_status sos
         WHERE sos.order_id = o.id AND sos.seller_id = :seller_id_status LIMIT 1), o.order_status) = "delivered"
       AND o.payment_status NOT IN ("failed", "refunded")
     GROUP BY p.id, p.name, v.sku, v.stock_quantity
     ORDER BY revenue DESC LIMIT 10'
);
$top->bindValue(':seller_id', $sellerId, PDO::PARAM_INT);
$top->bindValue(':seller_id_status', $sellerId, PDO::PARAM_INT);
$top->execute();
$metrics['top_products'] = $top->fetchAll();

foreach (['product_count', 'stock_count', 'low_stock_count', 'order_count', 'pending_count', 'confirmed_count', 'shipping_count', 'delivered_count', 'revenue'] as $metric) {
    $metrics[$metric] = (float) ($metrics[$metric] ?? 0);
}

foreach ($metrics['top_products'] as &$topProduct) {
    $topProduct['id'] = (int) $topProduct['id'];
    $topProduct['sold_count'] = (int) $topProduct['sold_count'];
    $topProduct['stock_quantity'] = (int) $topProduct['stock_quantity'];
    $topProduct['revenue'] = (float) $topProduct['revenue'];
}
unset($topProduct);

json_success($metrics);
