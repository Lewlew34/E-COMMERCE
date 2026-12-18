<?php
declare(strict_types=1);
require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';

require_customer();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Phương thức không hỗ trợ.', 405);
$body = get_json_body();
$items = $body['items'] ?? [];
if (!is_array($items) || !$items || count($items) > 100) json_error('Giỏ hàng không hợp lệ.', 422);
$ids = [];
foreach ($items as $item) {
    $id = filter_var($item['variantId'] ?? null, FILTER_VALIDATE_INT);
    if ($id === false || $id < 1) json_error('Sản phẩm không hợp lệ.', 422);
    $ids[$id] = $id;
}
$placeholders = implode(',', array_fill(0, count($ids), '?'));
$stmt = get_db_connection()->prepare('SELECT v.id AS variant_id, p.seller_id, u.shop_name, w.address, w.city, w.latitude AS lat, w.longitude AS lng
 FROM product_variants v JOIN products p ON p.id = v.product_id
 LEFT JOIN users u ON u.id = p.seller_id
 LEFT JOIN seller_warehouses w ON w.seller_id = p.seller_id
 WHERE v.id IN (' . $placeholders . ')');
$stmt->execute(array_values($ids));
$rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
if (count($rows) !== count($ids)) json_error('Không thể xác định kho hàng.', 422);
json_success($rows);
