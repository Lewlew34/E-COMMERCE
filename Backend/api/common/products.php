<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';

try {
    $conn = get_db_connection();
    $limit = isset($_GET['limit']) ? max(1, min(100, (int) $_GET['limit'])) : 50;
    $page = max(1, (int) ($_GET['page'] ?? 1));
    $offset = ($page - 1) * $limit;
    $sort = (string) ($_GET['sort'] ?? 'newest');
    if (!in_array($sort, ['newest', 'best_selling'], true)) json_error('Kiểu sắp xếp không hợp lệ.', 422);
    $orderBy = $sort === 'best_selling' ? 'sold_count DESC, p.created_at DESC, p.id DESC' : 'p.created_at DESC, p.id DESC';
    $minPrice = isset($_GET['min_price']) ? filter_var($_GET['min_price'], FILTER_VALIDATE_FLOAT) : null;
    $maxPrice = isset($_GET['max_price']) ? filter_var($_GET['max_price'], FILTER_VALIDATE_FLOAT) : null;
    if ($minPrice === false || $maxPrice === false || ($minPrice !== null && $minPrice < 0) || ($maxPrice !== null && $maxPrice < 0) || ($minPrice !== null && $maxPrice !== null && $minPrice > $maxPrice)) json_error('Khoảng giá không hợp lệ.', 422);
    $priceFilter = '';
    if ($minPrice !== null) $priceFilter .= ' AND v.price >= :min_price';
    if ($maxPrice !== null) $priceFilter .= ' AND v.price <= :max_price';
    $brandId = isset($_GET['brand_id']) ? filter_var($_GET['brand_id'], FILTER_VALIDATE_INT) : null;
    $categoryId = isset($_GET['category_id']) ? filter_var($_GET['category_id'], FILTER_VALIDATE_INT) : null;
    if ($brandId === false || $categoryId === false || ($brandId !== null && $brandId < 1) || ($categoryId !== null && $categoryId < 1)) json_error('Danh mục hoặc thương hiệu không hợp lệ.', 422);
    $featuredOnly = ($_GET['featured'] ?? '0') === '1';
    $whereFilter = $featuredOnly ? ' AND p.is_featured = 1' : '';
    if ($brandId !== null) $whereFilter .= ' AND p.brand_id = :brand_id';
    $categoryIds = [];
    if ($categoryId !== null) {
        $categories = $conn->query('SELECT id, parent_id FROM categories')->fetchAll();
        $categoryIds = [$categoryId];
        do {
            $previousCount = count($categoryIds);
            foreach ($categories as $category) {
                if ($category['parent_id'] !== null && in_array((int) $category['parent_id'], $categoryIds, true) && !in_array((int) $category['id'], $categoryIds, true)) $categoryIds[] = (int) $category['id'];
            }
        } while (count($categoryIds) !== $previousCount);
        $whereFilter .= ' AND p.category_id IN (' . implode(',', array_map('intval', $categoryIds)) . ')';
    }

    $query = "
        SELECT 
            p.id, p.name, p.slug, p.description, p.specifications, p.created_at, p.is_featured,
            p.seller_id, seller.shop_name, seller.shop_address, seller.business_category,
            b.id AS brand_id, b.name AS brand_name, b.slug AS brand_slug, b.logo AS brand_logo,
            c.id AS category_id, c.name AS category_name, c.slug AS category_slug,
            MIN(CASE
                WHEN fsi.id IS NOT NULL AND NOW() BETWEEN fs.start_time AND fs.end_time
                     AND fsi.sold_count < fsi.stock_limit THEN fsi.flash_sale_price
                ELSE v.price
            END) AS price,
            MIN(CASE
                WHEN fsi.id IS NOT NULL AND NOW() BETWEEN fs.start_time AND fs.end_time
                     AND fsi.sold_count < fsi.stock_limit THEN v.price
                ELSE v.compare_at_price
            END) AS compare_price,
            MAX(CASE
                WHEN fsi.id IS NOT NULL AND NOW() BETWEEN fs.start_time AND fs.end_time
                     AND fsi.sold_count < fsi.stock_limit THEN 1
                ELSE 0
            END) AS is_flash_sale,
            MIN(CASE WHEN fsi.id IS NOT NULL AND NOW() BETWEEN fs.start_time AND fs.end_time
                     THEN fs.start_time ELSE NULL END) AS flash_sale_start_time,
            MIN(CASE WHEN fsi.id IS NOT NULL AND NOW() BETWEEN fs.start_time AND fs.end_time
                     THEN fs.end_time ELSE NULL END) AS flash_sale_end_time,
            SUM(v.stock_quantity) AS total_stock,
            MIN(v.image) AS thumbnail,
            MIN(v.id) AS variant_id,
            COALESCE(MAX(sales.sold_count), 0) AS sold_count
        FROM products p
        LEFT JOIN brands b ON p.brand_id = b.id
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN users seller ON seller.id = p.seller_id
        JOIN product_variants v ON p.id = v.product_id $priceFilter
        LEFT JOIN flash_sale_items fsi ON fsi.variant_id = v.id
        LEFT JOIN flash_sales fs ON fs.id = fsi.flash_sale_id
        LEFT JOIN (
            SELECT pv.product_id, SUM(oi.quantity) AS sold_count
            FROM order_items oi
            JOIN product_variants pv ON pv.id = oi.variant_id
            JOIN orders o ON o.id = oi.order_id
            LEFT JOIN seller_order_status sos ON sos.order_id = o.id AND sos.seller_id = oi.seller_id
            WHERE o.order_status <> 'cancelled'
              AND COALESCE(sos.status, o.order_status) = 'delivered'
              AND o.payment_status NOT IN ('failed', 'refunded')
            GROUP BY pv.product_id
        ) sales ON sales.product_id = p.id
        WHERE p.status = 'published'
          AND (p.seller_id IS NULL OR seller.status = 'active') $whereFilter
        GROUP BY p.id, p.name, p.slug, p.description, p.specifications, p.created_at, p.is_featured,
                 b.id, b.name, b.slug, b.logo, c.id, c.name, c.slug
        ORDER BY $orderBy
        LIMIT :limit OFFSET :offset
    ";

    $stmt = $conn->prepare($query);
    $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    if ($minPrice !== null) $stmt->bindValue(':min_price', $minPrice);
    if ($maxPrice !== null) $stmt->bindValue(':max_price', $maxPrice);
    if ($brandId !== null) $stmt->bindValue(':brand_id', $brandId, PDO::PARAM_INT);
    $stmt->execute();
    
    $products = [];
    while ($row = $stmt->fetch()) {
        $row['specifications'] = json_decode((string) ($row['specifications'] ?? '{}'), true);
        $products[] = $row;
    }

    json_success($products);
} catch (PDOException $exception) {
    json_error("Lỗi khi tải danh sách sản phẩm: " . $exception->getMessage(), 500);
}
