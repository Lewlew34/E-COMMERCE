<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/auth_guard.php';

/**
 * Cấu hình tài khoản nhận VietQR (có thể override qua biến môi trường .env).
 */
function get_vietqr_config(): array
{
    $bankId = trim((string) (getenv('VIETQR_BANK_ID') ?: ($_ENV['VIETQR_BANK_ID'] ?? 'ACB')));
    $accountNo = trim((string) (getenv('VIETQR_ACCOUNT_NO') ?: ($_ENV['VIETQR_ACCOUNT_NO'] ?? '16010991')));
    $accountName = trim((string) (getenv('VIETQR_ACCOUNT_NAME') ?: ($_ENV['VIETQR_ACCOUNT_NAME'] ?? 'DANG ANH KHOA')));
    $template = trim((string) (getenv('VIETQR_TEMPLATE') ?: ($_ENV['VIETQR_TEMPLATE'] ?? 'compact2')));

    return [
        'bankId' => strtoupper($bankId),
        'accountNo' => $accountNo,
        'accountName' => strtoupper($accountName),
        'template' => $template,
    ];
}

function build_vietqr_image_url(array $cfg, int $amount, string $addInfo): string
{
    $query = http_build_query([
        'amount' => max(0, $amount),
        'addInfo' => $addInfo,
        'accountName' => $cfg['accountName'],
    ]);
    return sprintf(
        'https://img.vietqr.io/image/%s-%s-%s.png?%s',
        rawurlencode($cfg['bankId']),
        rawurlencode($cfg['accountNo']),
        rawurlencode($cfg['template']),
        $query
    );
}

$pdo = get_db_connection();
$customer = require_customer();
$userId = (int) $customer['id'];

$action = $_GET['action'] ?? 'create';
$method = $_SERVER['REQUEST_METHOD'];
$rawBody = get_json_body();
if (!is_array($rawBody)) {
    $rawBody = [];
}

// 1. TẠO THÔNG TIN & ẢNH VIETQR CHO ĐƠN HÀNG
if ($action === 'create' && $method === 'POST') {
    $orderCode = trim((string) ($rawBody['orderCode'] ?? ($rawBody['order_code'] ?? '')));
    if ($orderCode === '') {
        json_error('Thiếu mã đơn hàng (orderCode).', 422);
    }

    $stmt = $pdo->prepare(
        'SELECT id, user_id, order_code, total_amount, shipping_fee, final_amount, payment_status, order_status
         FROM orders
         WHERE order_code = :order_code AND user_id = :user_id
         LIMIT 1'
    );
    $stmt->execute([
        'order_code' => $orderCode,
        'user_id' => $userId,
    ]);
    $order = $stmt->fetch();

    if (!$order) {
        json_error('Không tìm thấy đơn hàng của bạn.', 404);
    }

    $amount = (int) round((float) ($order['final_amount'] ?: ((float) $order['total_amount'] + (float) $order['shipping_fee'])));
    $cfg = get_vietqr_config();
    $transferNote = preg_replace('/[^A-Za-z0-9_-]/', '', (string) $order['order_code']) ?: (string) $order['order_code'];
    $qrUrl = build_vietqr_image_url($cfg, $amount, $transferNote);

    json_response([
        'status' => 'success',
        'success' => true,
        'data' => [
            'orderId' => (int) $order['id'],
            'orderCode' => (string) $order['order_code'],
            'amount' => $amount,
            'bankId' => $cfg['bankId'],
            'accountNo' => $cfg['accountNo'],
            'accountName' => $cfg['accountName'],
            'transferNote' => $transferNote,
            'qrImageUrl' => $qrUrl,
            'paymentStatus' => (string) ($order['payment_status'] ?? 'pending'),
        ],
    ]);
}

// 2. XÁC NHẬN GIAO DỊCH CHUYỂN KHOẢN VIETQR
if ($action === 'confirm' && $method === 'POST') {
    $orderCode = trim((string) ($rawBody['orderCode'] ?? ($rawBody['order_code'] ?? '')));
    $txnRef = trim((string) ($rawBody['transactionId'] ?? ($rawBody['txnRef'] ?? '')));

    if ($orderCode === '') {
        json_error('Thiếu mã đơn hàng cần xác nhận.', 422);
    }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            'SELECT id, user_id, order_code, final_amount, payment_status, order_status
             FROM orders
             WHERE order_code = :order_code AND user_id = :user_id
             FOR UPDATE'
        );
        $stmt->execute([
            'order_code' => $orderCode,
            'user_id' => $userId,
        ]);
        $order = $stmt->fetch();

        if (!$order) {
            $pdo->rollBack();
            json_error('Không tìm thấy đơn hàng của bạn.', 404);
        }

        $orderId = (int) $order['id'];
        $finalTxnId = $txnRef !== '' ? $txnRef : ('VIETQR-' . date('YmdHis') . '-' . strtoupper(bin2hex(random_bytes(2))));

        $pdo->prepare(
            'UPDATE orders
             SET payment_status = "paid",
                 order_status = CASE WHEN order_status = "pending" THEN "confirmed" ELSE order_status END,
                 updated_at = NOW()
             WHERE id = :id'
        )->execute(['id' => $orderId]);

        $payStmt = $pdo->prepare('SELECT id FROM payments WHERE order_id = :order_id ORDER BY id DESC LIMIT 1');
        $payStmt->execute(['order_id' => $orderId]);
        $existingPayment = $payStmt->fetch();

        if ($existingPayment) {
            $pdo->prepare(
                'UPDATE payments
                 SET payment_method = "BANK_TRANSFER",
                     amount = :amount,
                     transaction_id = :txn_id,
                     status = "paid",
                     paid_at = COALESCE(paid_at, NOW())
                 WHERE id = :id'
            )->execute([
                'amount' => (float) $order['final_amount'],
                'txn_id' => $finalTxnId,
                'id' => (int) $existingPayment['id'],
            ]);
        } else {
            $pdo->prepare(
                'INSERT INTO payments (order_id, payment_method, amount, transaction_id, status, paid_at)
                 VALUES (:order_id, "BANK_TRANSFER", :amount, :txn_id, "paid", NOW())'
            )->execute([
                'order_id' => $orderId,
                'amount' => (float) $order['final_amount'],
                'txn_id' => $finalTxnId,
            ]);
        }

        $pdo->commit();

        json_response([
            'status' => 'success',
            'success' => true,
            'message' => 'Đã xác nhận giao dịch chuyển khoản VietQR.',
            'data' => [
                'orderId' => $orderId,
                'orderCode' => (string) $order['order_code'],
                'transactionId' => $finalTxnId,
                'paymentStatus' => 'paid',
                'orderStatus' => 'confirmed',
            ],
        ]);
    } catch (\Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_error('Không thể xác nhận giao dịch VietQR: ' . $e->getMessage(), 500);
    }
}

json_error('Hành động không hợp lệ.', 404);
