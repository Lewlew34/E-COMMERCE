<?php
declare(strict_types=1);
require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';

require_admin();
$pdo = get_db_connection();
$resource = (string) ($_GET['resource'] ?? '');
if (!in_array($resource, ['categories', 'brands'], true)) json_error('Tài nguyên không hợp lệ.', 422);
$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'GET') {
    $columns = $resource === 'categories' ? 'id, name, slug, parent_id, description' : 'id, name, slug, logo';
    json_success($pdo->query("SELECT $columns FROM $resource ORDER BY id ASC")->fetchAll());
}
if ($method === 'POST') {
    $body = get_json_body();
    $name = trim((string) ($body['name'] ?? ''));
    $slug = trim((string) ($body['slug'] ?? ''));
    if ($name === '' || mb_strlen($name) > 255 || !preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug) || strlen($slug) > 255) {
        json_error('Tên hoặc slug không hợp lệ.', 422);
    }
    try {
        if ($resource === 'categories') {
            $parent = $body['parentId'] ?? null;
            if ($parent !== null) {
                $parent = filter_var($parent, FILTER_VALIDATE_INT);
                if ($parent === false || $parent < 1) json_error('Danh mục cha không hợp lệ.', 422);
                $check = $pdo->prepare('SELECT id FROM categories WHERE id = :id');
                $check->execute(['id' => $parent]);
                if (!$check->fetch()) json_error('Danh mục cha không tồn tại.', 422);
            }
            $stmt = $pdo->prepare('INSERT INTO categories (name, slug, parent_id, description) VALUES (:name, :slug, :parent, :description)');
            $stmt->execute(['name' => $name, 'slug' => $slug, 'parent' => $parent, 'description' => trim((string) ($body['description'] ?? ''))]);
        } else {
            $logo = trim((string) ($body['logo'] ?? ''));
            if (strlen($logo) > 500) json_error('Logo URL quá dài.', 422);
            $stmt = $pdo->prepare('INSERT INTO brands (name, slug, logo) VALUES (:name, :slug, :logo)');
            $stmt->execute(['name' => $name, 'slug' => $slug, 'logo' => $logo ?: null]);
        }
        json_success(['id' => (int) $pdo->lastInsertId()], 'Đã thêm thành công.', 201);
    } catch (PDOException $error) {
        if ($error->getCode() === '23000') json_error('Tên hoặc slug đã tồn tại.', 409);
        throw $error;
    }
}
if ($method === 'DELETE') {
    $id = require_positive_int($_GET['id'] ?? null, 'ID');
    $dependentTable = $resource === 'categories' ? 'categories' : 'products';
    $dependentColumn = $resource === 'categories' ? 'parent_id' : 'brand_id';
    $productColumn = $resource === 'categories' ? 'category_id' : 'brand_id';
    $check = $pdo->prepare("SELECT (SELECT COUNT(*) FROM products WHERE $productColumn = :product_id) +
      (SELECT COUNT(*) FROM $dependentTable WHERE $dependentColumn = :dependent_id) AS total");
    $check->execute(['product_id' => $id, 'dependent_id' => $id]);
    if ((int) $check->fetchColumn() > 0) json_error('Mục này đang được sử dụng, không thể xóa.', 409);
    $stmt = $pdo->prepare("DELETE FROM $resource WHERE id = :id");
    $stmt->execute(['id' => $id]);
    if ($stmt->rowCount() !== 1) json_error('Không tìm thấy mục cần xóa.', 404);
    json_success(null, 'Đã xóa thành công.');
}
json_error('Phương thức không hỗ trợ.', 405);
