<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';

$seller = require_seller();
$sellerId = (int) $seller['id'];
$pdo = get_db_connection();
$method = $_SERVER['REQUEST_METHOD'];

// 1. GET: Danh sách đơn hàng có chứa sản phẩm của shop
if ($method === 'GET') {
    $stmt = $pdo->prepare(
        'SELECT o.id, o.user_id, o.order_code, o.total_amount, o.shipping_fee, o.shipping_method, o.final_amount,
                o.payment_status, o.order_status, o.shipping_address_snapshot, o.created_at, o.updated_at,
                COALESCE(sos.status, o.order_status) AS seller_status,
                sos.tracking_number,
                u.full_name, u.phone,
               (SELECT SUM(oi.total_price) FROM order_items oi
                WHERE oi.order_id = o.id AND oi.seller_id = :seller_id_total) AS seller_total,
               pay.payment_method
         FROM orders o
         JOIN users u ON u.id = o.user_id
         LEFT JOIN seller_order_status sos ON sos.order_id = o.id AND sos.seller_id = :seller_id
         LEFT JOIN (SELECT order_id, MAX(payment_method) AS payment_method FROM payments GROUP BY order_id) pay
           ON pay.order_id = o.id
         WHERE (0 = :detail_id OR o.id = :order_id) AND EXISTS (SELECT 1 FROM order_items own_items
                       WHERE own_items.order_id = o.id AND own_items.seller_id = :seller_id_orders)
         ORDER BY o.created_at DESC'
    );
    $stmt->execute([
        'seller_id' => $sellerId,
        'seller_id_total' => $sellerId,
        'seller_id_orders' => $sellerId,
        'detail_id' => isset($_GET['id']) ? max(1, (int) $_GET['id']) : 0,
        'order_id' => isset($_GET['id']) ? max(1, (int) $_GET['id']) : 0,
    ]);

    $itemsStmt = $pdo->prepare(
        'SELECT oi.id, oi.variant_id, oi.product_name_snapshot, oi.variant_attributes_snapshot,
                oi.price, oi.quantity, oi.total_price, pv.image
         FROM order_items oi LEFT JOIN product_variants pv ON pv.id = oi.variant_id
         WHERE oi.order_id = :order_id AND oi.seller_id = :seller_id'
    );

    $historyStmt = $pdo->prepare(
        'SELECT h.id, h.old_status, h.new_status, h.changed_by, h.changed_by_role,
                h.reason, h.tracking_number, h.created_at, u.full_name AS changed_by_name
         FROM seller_order_status_history h
         LEFT JOIN users u ON u.id = h.changed_by
         WHERE h.order_id = :order_id AND h.seller_id = :seller_id
         ORDER BY h.created_at DESC, h.id DESC'
    );

    $orders = [];
    foreach ($stmt->fetchAll() as $row) {
        if (isset($_GET['id']) && (int) $row['id'] !== (int) $_GET['id']) { continue; }
        $itemsStmt->execute(['order_id' => (int) $row['id'], 'seller_id' => $sellerId]);
        $address = json_decode((string) $row['shipping_address_snapshot'], true);

        $history = [];
        if (isset($_GET['id'])) {
            $historyStmt->execute(['order_id' => (int) $row['id'], 'seller_id' => $sellerId]);
            $history = array_map(static function (array $h): array {
                return [
                    'id' => (int) $h['id'],
                    'oldStatus' => $h['old_status'],
                    'newStatus' => $h['new_status'],
                    'changedBy' => (int) $h['changed_by'],
                    'changedByName' => $h['changed_by_name'] ?? null,
                    'changedByRole' => $h['changed_by_role'],
                    'reason' => $h['reason'],
                    'trackingNumber' => $h['tracking_number'],
                    'createdAt' => $h['created_at'],
                ];
            }, $historyStmt->fetchAll());
        }

        $orderPayload = [
            'id' => (int) $row['id'],
            'userId' => (int) $row['user_id'],
            'orderCode' => $row['order_code'],
            'totalAmount' => (float) $row['seller_total'],
            'shippingMethod' => (string) ($row['shipping_method'] ?? 'standard'),
            'shippingFee' => (float) $row['shipping_fee'],
            'finalAmount' => (float) $row['seller_total'],
            'paymentStatus' => $row['payment_status'],
            'orderStatus' => $row['seller_status'],
            'sellerTrackingNumber' => $row['tracking_number'],
            'paymentMethod' => $row['payment_method'] ?? 'COD',
            'shippingAddressSnapshot' => is_array($address) ? $address : [
                'recipientName' => $row['full_name'],
                'phone' => $row['phone'] ?? '',
                'addressLine' => (string) $row['shipping_address_snapshot'],
                'city' => '',
            ],
            'items' => array_map(static function (array $item) use ($row): array {
                $attr = json_decode((string) $item['variant_attributes_snapshot'], true);
                return [
                    'id' => (int) $item['id'],
                    'orderId' => (int) $row['id'],
                    'variantId' => (int) $item['variant_id'],
                    'productNameSnapshot' => $item['product_name_snapshot'],
                    'variantAttributesSnapshot' => is_array($attr) ? $attr : [],
                    'price' => (float) $item['price'],
                    'quantity' => (int) $item['quantity'],
                    'totalPrice' => (float) $item['total_price'],
                    'image' => $item['image'] ?? '',
                ];
            }, $itemsStmt->fetchAll()),
            'createdAt' => $row['created_at'],
            'updatedAt' => $row['updated_at'],
        ];

        if (isset($_GET['id'])) {
            $orderPayload['statusHistory'] = $history;
        }

        $orders[] = $orderPayload;
    }

    if (isset($_GET['id'])) {
        if (!$orders) { json_error('Không tìm thấy đơn hàng của gian hàng.', 404); }
        json_success($orders[0]);
    }
    json_success($orders);
}

// 2. PATCH: Cập nhật trạng thái đơn hàng của shop + lưu lịch sử trong cùng transaction
if ($method === 'PATCH') {
    $orderId = require_positive_int($_GET['id'] ?? null, 'ID đơn hàng');
    $body = get_json_body();
    $nextStatus = (string) ($body['status'] ?? '');
    $reason = trim((string) ($body['reason'] ?? $body['note'] ?? ''));
    $trackingNumber = trim((string) ($body['trackingNumber'] ?? '')) ?: null;

    if (!in_array($nextStatus, ['confirmed', 'shipping', 'delivered', 'cancelled'], true)) {
        json_error('Trạng thái đơn hàng không hợp lệ.', 422);
    }

    if ($nextStatus === 'cancelled' && $reason === '') {
        json_error('Vui lòng nhập lý do hủy đơn hàng.', 422);
    }

    $pdo->beginTransaction();

    try {
        $stmt = $pdo->prepare(
            'SELECT o.id, o.order_code, o.order_status AS main_order_status,
                    COALESCE(sos.status, o.order_status) AS seller_status
             FROM orders o
             LEFT JOIN seller_order_status sos ON sos.order_id = o.id AND sos.seller_id = :seller_id
             WHERE o.id = :order_id
               AND EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.seller_id = :seller_id_items)
             FOR UPDATE'
        );
        $stmt->execute([
            'seller_id' => $sellerId,
            'order_id' => $orderId,
            'seller_id_items' => $sellerId,
        ]);
        $order = $stmt->fetch();

        if (!$order) {
            $pdo->rollBack();
            json_error('Không tìm thấy đơn hàng của gian hàng.', 404);
        }

        $currentStatus = (string) $order['seller_status'];
        $transitions = [
            'pending' => ['confirmed', 'cancelled'],
            'confirmed' => ['shipping', 'cancelled'],
            'shipping' => ['delivered'],
            'delivered' => [],
            'cancelled' => [],
        ];

        if (!in_array($nextStatus, $transitions[$currentStatus] ?? [], true)) {
            $pdo->rollBack();
            json_error("Không thể chuyển đơn từ trạng thái '$currentStatus' sang '$nextStatus'.", 409);
        }

        $pdo->prepare(
            'INSERT INTO seller_order_status (seller_id, order_id, status, tracking_number)
             VALUES (:seller_id, :order_id, :status, :tracking_number)
             ON DUPLICATE KEY UPDATE status = VALUES(status), tracking_number = VALUES(tracking_number)'
        )->execute([
            'seller_id' => $sellerId,
            'order_id' => $orderId,
            'status' => $nextStatus,
            'tracking_number' => $trackingNumber,
        ]);

        // Lưu lịch sử trạng thái cũ/mới, người đổi, thời gian, lý do trong cùng transaction
        $defaultReason = match ($nextStatus) {
            'confirmed' => 'Người bán xác nhận đơn hàng',
            'shipping' => $trackingNumber ? "Bàn giao vận chuyển (Mã vận đơn: $trackingNumber)" : 'Bắt đầu giao hàng',
            'delivered' => 'Xác nhận giao hàng thành công',
            'cancelled' => 'Người bán hủy đơn hàng',
            default => null,
        };

        $pdo->prepare(
            'INSERT INTO seller_order_status_history
                (order_id, seller_id, old_status, new_status, changed_by, changed_by_role, reason, tracking_number, created_at)
             VALUES
                (:order_id, :seller_id, :old_status, :new_status, :changed_by, :changed_by_role, :reason, :tracking_number, NOW())'
        )->execute([
            'order_id' => $orderId,
            'seller_id' => $sellerId,
            'old_status' => $currentStatus,
            'new_status' => $nextStatus,
            'changed_by' => $sellerId,
            'changed_by_role' => (string) ($seller['role'] ?? 'seller'),
            'reason' => $reason !== '' ? $reason : $defaultReason,
            'tracking_number' => $trackingNumber,
        ]);

        // Đồng bộ trạng thái sang bảng orders để trang khách hàng luôn đọc được trạng thái mới
        $syncMainStatus = $nextStatus;
        if ($nextStatus === 'cancelled') {
            $remainingActiveStmt = $pdo->prepare(
                'SELECT COUNT(*) AS cnt
                 FROM order_items oi
                 LEFT JOIN seller_order_status sos
                   ON sos.order_id = oi.order_id AND sos.seller_id = oi.seller_id
                 WHERE oi.order_id = :order_id
                   AND COALESCE(sos.status, "pending") <> "cancelled"'
            );
            $remainingActiveStmt->execute(['order_id' => $orderId]);
            $remainingCount = (int) ($remainingActiveStmt->fetch()['cnt'] ?? 0);
            if ($remainingCount > 0) {
                $syncMainStatus = null;
            }
        }

        if ($syncMainStatus !== null) {
            $pdo->prepare('UPDATE orders SET order_status = :status, updated_at = NOW() WHERE id = :id')
                ->execute(['status' => $syncMainStatus, 'id' => $orderId]);
        }

        if ($nextStatus === 'cancelled') {
            $ownedItems = $pdo->prepare(
                'SELECT oi.variant_id, oi.quantity, v.stock_quantity
                 FROM order_items oi JOIN product_variants v ON v.id = oi.variant_id
                 WHERE oi.order_id = :order_id AND oi.seller_id = :seller_id FOR UPDATE'
            );
            $ownedItems->execute(['order_id' => $orderId, 'seller_id' => $sellerId]);

            foreach ($ownedItems->fetchAll() as $item) {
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
                    'created_by' => $sellerId,
                ]);
            }
        }

        $pdo->commit();
        json_success([
            'orderId' => $orderId,
            'oldStatus' => $currentStatus,
            'newStatus' => $nextStatus,
            'changedBy' => $sellerId,
            'reason' => $reason !== '' ? $reason : $defaultReason,
        ], "Đã cập nhật trạng thái đơn hàng sang '$nextStatus'.");
    } catch (\Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Lỗi cập nhật trạng thái đơn hàng (FR-84): ' . $e->getMessage());
        json_error('Không thể cập nhật trạng thái đơn hàng do lỗi hệ thống.', 500);
    }
}

json_error('Phương thức không hỗ trợ.', 405);
