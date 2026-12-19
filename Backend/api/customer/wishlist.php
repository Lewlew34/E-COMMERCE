<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';

$customer = require_customer();
$pdo = get_db_connection();
$userId = (int) $customer['id'];
$method = $_SERVER['REQUEST_METHOD'];
header('Cache-Control: no-store');

if ($method === 'GET') {
    $stmt = $pdo->prepare('SELECT product_id FROM wishlists WHERE user_id = :user_id ORDER BY id DESC');
    $stmt->execute(['user_id' => $userId]);
    json_success(array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN)));
}

if ($method === 'POST') {
    $body = get_json_body();
    $productId = require_positive_int($body['productId'] ?? null, 'ID sản phẩm');
    $exists = $pdo->prepare('SELECT id FROM products WHERE id = :id LIMIT 1');
    $exists->execute(['id' => $productId]);
    if (!$exists->fetchColumn()) {
        json_error('Sản phẩm không tồn tại.', 404);
    }
    $stmt = $pdo->prepare('INSERT INTO wishlists (user_id, product_id) SELECT :user_id, :product_id WHERE NOT EXISTS (SELECT 1 FROM wishlists WHERE user_id = :check_user AND product_id = :check_product)');
    $stmt->execute(['user_id' => $userId, 'product_id' => $productId, 'check_user' => $userId, 'check_product' => $productId]);
    json_success(null, 'Đã thêm vào mục yêu thích.');
}

if ($method === 'DELETE') {
    $productId = require_positive_int($_GET['productId'] ?? null, 'ID sản phẩm');
    $stmt = $pdo->prepare('DELETE FROM wishlists WHERE user_id = :user_id AND product_id = :product_id');
    $stmt->execute(['user_id' => $userId, 'product_id' => $productId]);
    json_success(null, 'Đã bỏ khỏi mục yêu thích.');
}

json_error('Phương thức không hỗ trợ.', 405);
