<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';

$seller = require_seller();

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    json_error('Phương thức yêu cầu không được hỗ trợ.', 405);
}

try {
    $pdo = get_db_connection();
    $stmt = $pdo->prepare(<<<'SQL'
        SELECT
            o.id AS order_id,
            o.order_code,
            COALESCE(NULLIF(pay.payment_method, ''), '') AS payment_method,
            NULLIF(pay.transaction_id, '') AS transaction_id,
            COALESCE(NULLIF(pay.status, ''), NULLIF(o.payment_status, ''), 'pending') AS payment_status,
            COALESCE(pay.paid_at, o.created_at) AS transaction_time,
            (
                SELECT COALESCE(SUM(oi.total_price), 0)
                FROM order_items oi
                WHERE oi.order_id = o.id AND oi.seller_id = :seller_amount_id
            ) AS amount
         FROM orders o
         LEFT JOIN payments pay
           ON pay.id = (
                SELECT p2.id
                FROM payments p2
                WHERE p2.order_id = o.id
                ORDER BY p2.id DESC
                LIMIT 1
           )
         WHERE EXISTS (
            SELECT 1
            FROM order_items own_items
            WHERE own_items.order_id = o.id AND own_items.seller_id = :seller_order_id
         )
         ORDER BY COALESCE(pay.paid_at, o.created_at) DESC, o.id DESC
        SQL);
    $stmt->execute([
        'seller_amount_id' => $seller['id'],
        'seller_order_id' => $seller['id'],
    ]);

    $records = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $rawMethod = strtoupper(trim((string) ($row['payment_method'] ?? '')));
        if (str_contains($rawMethod, 'VNPAY')) {
            $methodLabel = 'VNPay';
        } elseif (str_contains($rawMethod, 'PAYPAL')) {
            $methodLabel = 'PayPal';
        } elseif (str_contains($rawMethod, 'COD')) {
            $methodLabel = 'COD';
        } else {
            $methodLabel = $rawMethod !== '' ? (string) $row['payment_method'] : 'Chưa xác định';
        }

        $rawStatus = strtolower(trim((string) ($row['payment_status'] ?? 'pending')));
        if (in_array($rawStatus, ['paid', 'completed', 'success', 'succeeded', 'captured', 'da_thanh_toan'], true)) {
            $statusKey = 'paid';
            $statusLabel = 'Đã thanh toán';
        } elseif ($rawStatus === 'refunded') {
            $statusKey = 'failed';
            $statusLabel = 'Đã hoàn tiền';
        } elseif (in_array($rawStatus, ['failed', 'cancelled', 'canceled', 'error'], true)) {
            $statusKey = 'failed';
            $statusLabel = 'Thất bại / Đã hủy';
        } else {
            $statusKey = 'pending';
            $statusLabel = 'Chờ thanh toán';
        }

        $records[] = [
            'orderId' => (int) $row['order_id'],
            'orderCode' => (string) $row['order_code'],
            'transactionId' => $row['transaction_id'] !== null ? (string) $row['transaction_id'] : null,
            'paymentMethod' => $methodLabel,
            'amount' => (float) ($row['amount'] ?? 0),
            'createdAt' => (string) ($row['transaction_time'] ?? ''),
            'paymentStatus' => $statusLabel,
            'statusKey' => $statusKey,
        ];
    }

    json_success($records);
} catch (Throwable $error) {
    error_log($error->__toString());
    json_error('Không thể tải lịch sử thanh toán của gian hàng.', 500);
}
