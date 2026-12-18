<?php
declare(strict_types=1);
require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';

$seller = require_seller();
$pdo = get_db_connection();
$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'GET') {
    $stmt = $pdo->prepare('SELECT address, city, latitude AS lat, longitude AS lng FROM seller_warehouses WHERE seller_id = :id');
    $stmt->execute(['id' => $seller['id']]);
    $warehouse = $stmt->fetch(PDO::FETCH_ASSOC);
    json_success($warehouse ?: []);
}
if ($method !== 'PUT') json_error('Phương thức không hỗ trợ.', 405);
$body = get_json_body();
$address = trim((string) ($body['address'] ?? ''));
$city = trim((string) ($body['city'] ?? ''));
$lat = filter_var($body['lat'] ?? null, FILTER_VALIDATE_FLOAT);
$lng = filter_var($body['lng'] ?? null, FILTER_VALIDATE_FLOAT);
if ($address === '' || mb_strlen($address) > 1000 || $city === '' || mb_strlen($city) > 100
    || $lat === false || $lat < -90 || $lat > 90 || $lng === false || $lng < -180 || $lng > 180) {
    json_error('Vị trí kho không hợp lệ.', 422);
}
$stmt = $pdo->prepare('INSERT INTO seller_warehouses (seller_id, address, city, latitude, longitude)
 VALUES (:id, :address, :city, :lat, :lng)
 ON DUPLICATE KEY UPDATE address = VALUES(address), city = VALUES(city), latitude = VALUES(latitude), longitude = VALUES(longitude)');
$stmt->execute(['id' => $seller['id'], 'address' => $address, 'city' => $city, 'lat' => $lat, 'lng' => $lng]);
json_success(['address' => $address, 'city' => $city, 'lat' => $lat, 'lng' => $lng]);
