<?php
declare(strict_types=1);

$cancelAllowedOrigins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
];
$cancelOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($cancelOrigin !== '' && in_array($cancelOrigin, $cancelAllowedOrigins, true)) {
    header("Access-Control-Allow-Origin: $cancelOrigin");
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
} else {
    header('Access-Control-Allow-Origin: http://localhost:3000');
    header('Access-Control-Allow-Credentials: true');
}
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if (strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? '')) === 'OPTIONS') {
    http_response_code(204);
    exit;
}

require_once dirname(__DIR__) . '/config/cors.php';
require_once dirname(__DIR__) . '/core/auth_guard.php';

ini_set('display_errors', '0');
error_reporting(E_ALL & ~E_DEPRECATED & ~E_USER_DEPRECATED);

function send_cancel_json(array $payload, int $statusCode = 200): void
{
    while (ob_get_level() > 0) {
        @ob_end_clean();
    }
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $severity)) {
        return false;
    }
    if ($severity === E_DEPRECATED || $severity === E_USER_DEPRECATED) {
        return true;
    }
    send_cancel_json([
        'success' => false,
        'message' => "Lỗi PHP ($file:$line): $message",
    ], 500);
});

set_exception_handler(static function (\Throwable $e): void {
    send_cancel_json([
        'success' => false,
        'message' => 'Lỗi hệ thống khi hủy đơn hàng: ' . $e->getMessage(),
    ], 500);
});

function load_cancel_dotenv_all(): void
{
    $candidates = [
        dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'Backend' . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'TechMart' . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__) . DIRECTORY_SEPARATOR . 'config' . DIRECTORY_SEPARATOR . '.env',
    ];

    foreach (array_unique($candidates) as $envFile) {
        if (!is_file($envFile) || !is_readable($envFile)) {
            continue;
        }
        $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (!is_array($lines)) {
            continue;
        }
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '#')) {
                continue;
            }
            if (str_starts_with($trimmed, 'export ')) {
                $trimmed = trim(substr($trimmed, 7));
            }
            if (!str_contains($trimmed, '=')) {
                continue;
            }
            [$key, $rawVal] = explode('=', $trimmed, 2);
            $key = trim($key);
            if ($key === '') {
                continue;
            }
            $val = trim($rawVal);
            if ($val !== '' && !str_starts_with($val, '"') && !str_starts_with($val, "'")) {
                $hashPos = strpos($val, ' #');
                if ($hashPos !== false) {
                    $val = rtrim(substr($val, 0, $hashPos));
                }
            }
            $val = trim($val, " \t\n\r\0\x0B\"'");
            $_ENV[$key] = $val;
            $_SERVER[$key] = $val;
            @putenv("$key=$val");
        }
    }
}

load_cancel_dotenv_all();

$candidateDbPaths = [
    dirname(__DIR__, 2) . '/config/database.php',
    dirname(__DIR__) . '/config/database.php',
    dirname(__DIR__, 3) . '/config/database.php',
    dirname(__DIR__, 2) . '/Backend/config/database.php',
];

$loadedDbPath = null;
foreach ($candidateDbPaths as $path) {
    if (is_file($path)) {
        require_once $path;
        $loadedDbPath = $path;
        break;
    }
}

if ($loadedDbPath === null) {
    send_cancel_json([
        'success' => false,
        'message' => 'Không tìm thấy file database.php.',
    ], 500);
}

function resolve_cancel_pdo(): PDO
{
    foreach (['get_db_connection', 'getPDO', 'getConnection', 'db'] as $fn) {
        if (function_exists($fn)) {
            $conn = $fn();
            if ($conn instanceof PDO) {
                return $conn;
            }
        }
    }
    if (isset($GLOBALS['pdo']) && $GLOBALS['pdo'] instanceof PDO) {
        return $GLOBALS['pdo'];
    }
    throw new \RuntimeException('Không tìm thấy kết nối PDO hợp lệ từ file database.php.');
}

function cancel_env_val(string ...$keys): string
{
    foreach ($keys as $key) {
        if (isset($_ENV[$key]) && trim((string) $_ENV[$key]) !== '') {
            return trim((string) $_ENV[$key]);
        }
        $envVal = getenv($key);
        if ($envVal !== false && trim((string) $envVal) !== '') {
            return trim((string) $envVal);
        }
    }
    return '';
}

function get_paypal_access_token(string $paypalBaseUrl, string $clientId, string $secret): array
{
    $ch = curl_init();
    curl_setopt_array($ch, [
        CURLOPT_URL => "$paypalBaseUrl/v1/oauth2/token",
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query(['grant_type' => 'client_credentials']),
        CURLOPT_USERPWD => trim($clientId) . ':' . trim($secret),
        CURLOPT_HTTPHEADER => [
            'Accept: application/json',
            'Accept-Language: en_US',
            'Content-Type: application/x-www-form-urlencoded',
        ],
        CURLOPT_TIMEOUT => 20,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => 0,
    ]);
    $tokenRaw = curl_exec($ch);
    $curlErr = curl_error($ch);
    $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);

    if ($tokenRaw === false || $curlErr !== '' || $httpCode >= 400) {
        $detail = $curlErr !== '' ? "cURL: $curlErr" : "HTTP $httpCode ($tokenRaw)";
        return ['ok' => false, 'http' => $httpCode, 'message' => "Không thể lấy token PayPal để hoàn tiền ($detail)."];
    }

    $tokenData = json_decode((string) $tokenRaw, true);
    $accessToken = $tokenData['access_token'] ?? null;
    if (!is_string($accessToken) || $accessToken === '') {
        return ['ok' => false, 'http' => 502, 'message' => 'Không nhận được access token từ PayPal.'];
    }

    return ['ok' => true, 'token' => $accessToken];
}

function resolve_paypal_capture_id(string $paypalBaseUrl, string $accessToken, string $candidateId): string
{
    $trimmed = trim($candidateId);
    if ($trimmed === '') {
        return '';
    }

    $ch = curl_init();
    curl_setopt_array($ch, [
        CURLOPT_URL => "$paypalBaseUrl/v2/checkout/orders/" . rawurlencode($trimmed),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            "Authorization: Bearer $accessToken",
        ],
        CURLOPT_TIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => 0,
    ]);
    $raw = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if ($raw !== false && $code >= 200 && $code < 300) {
        $data = json_decode((string) $raw, true);
        $capId = (string) ($data['purchase_units'][0]['payments']['captures'][0]['id'] ?? '');
        if ($capId !== '') {
            return $capId;
        }
    }

    return $trimmed;
}

function refund_paypal_capture(
    string $paypalBaseUrl,
    string $clientId,
    string $secret,
    string $rawTxId,
    ?float $amountUsd = null,
    string $currency = 'USD',
    string $reason = 'Khách hàng hủy đơn hàng'
): array {
    $tokenRes = get_paypal_access_token($paypalBaseUrl, $clientId, $secret);
    if (!$tokenRes['ok']) {
        return $tokenRes;
    }
    $accessToken = (string) $tokenRes['token'];
    $captureId = resolve_paypal_capture_id($paypalBaseUrl, $accessToken, $rawTxId);

    $payload = ['note_to_payer' => mb_substr($reason, 0, 120)];
    if ($amountUsd !== null && $amountUsd > 0 && strtoupper($currency) === 'USD') {
        $payload['amount'] = [
            'value' => number_format($amountUsd, 2, '.', ''),
            'currency_code' => 'USD',
        ];
    }

    $ch = curl_init();
    curl_setopt_array($ch, [
        CURLOPT_URL => "$paypalBaseUrl/v2/payments/captures/" . rawurlencode($captureId) . "/refund",
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($payload),
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            "Authorization: Bearer $accessToken",
            'PayPal-Request-Id: refund-' . md5($captureId . '|cancel-order'),
        ],
        CURLOPT_TIMEOUT => 20,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => 0,
    ]);
    $refundRaw = curl_exec($ch);
    $refundErr = curl_error($ch);
    $refundHttp = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);

    if ($refundRaw === false || $refundErr !== '') {
        return ['ok' => false, 'http' => 502, 'message' => "Lỗi kết nối khi gọi PayPal Refund: $refundErr"];
    }

    $refundData = json_decode((string) $refundRaw, true);
    $refundStatus = strtoupper((string) ($refundData['status'] ?? ''));

    if ($refundHttp >= 200 && $refundHttp < 300 && in_array($refundStatus, ['COMPLETED', 'PENDING'], true)) {
        return [
            'ok' => true,
            'http' => $refundHttp,
            'refundId' => (string) ($refundData['id'] ?? ('REF-' . strtoupper(substr(sha1($captureId), 0, 12)))),
            'captureIdUsed' => $captureId,
            'status' => $refundStatus,
        ];
    }

    $msg = (string) ($refundData['message'] ?? $refundData['details'][0]['description'] ?? "PayPal Refund HTTP $refundHttp");
    return ['ok' => false, 'http' => $refundHttp, 'captureIdUsed' => $captureId, 'message' => $msg];
}

function restore_order_stock_if_possible(PDO $pdo, int $orderId): void
{
    $stmt = $pdo->prepare('SELECT oi.variant_id, oi.quantity, pv.stock_quantity FROM order_items oi JOIN product_variants pv ON pv.id = oi.variant_id WHERE oi.order_id = :id FOR UPDATE');
    $stmt->execute(['id' => $orderId]);
    foreach ($stmt->fetchAll() as $item) {
        $quantity = (int) $item['quantity'];
        $previous = (int) $item['stock_quantity'];
        $pdo->prepare('UPDATE product_variants SET stock_quantity = stock_quantity + :quantity WHERE id = :id')->execute(['quantity' => $quantity, 'id' => $item['variant_id']]);
        $pdo->prepare('INSERT INTO inventory_logs (variant_id, type, quantity_changed, previous_stock, new_stock, reference_id, created_by) VALUES (:variant, "return", :quantity, :previous, :next, :reference, :user)')->execute(['variant' => $item['variant_id'], 'quantity' => $quantity, 'previous' => $previous, 'next' => $previous + $quantity, 'reference' => $orderId, 'user' => $_SESSION['auth_user_id']]);
    }
}

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? ''));
if (!in_array($method, ['POST', 'PUT', 'PATCH'], true)) {
    send_cancel_json(['success' => false, 'message' => 'Phương thức không hỗ trợ.'], 405);
}

$customer = require_customer();
$rawBody = file_get_contents('php://input');
$input = json_decode((string) $rawBody, true);
if (!is_array($input)) {
    $input = $_POST;
}

$orderRef = $input['orderId'] ?? ($input['id'] ?? ($input['orderCode'] ?? ($input['order_code'] ?? ($_GET['orderId'] ?? ($_GET['id'] ?? null)))));
$reason = trim((string) ($input['reason'] ?? 'Khách hàng hủy đơn hàng'));

if ($orderRef === null || trim((string) $orderRef) === '') {
    send_cancel_json(['success' => false, 'message' => 'Thiếu mã đơn hàng cần hủy.'], 422);
}

$pdo = resolve_cancel_pdo();

$orderStmt = ctype_digit((string) $orderRef)
    ? $pdo->prepare('SELECT * FROM orders WHERE id = :ref AND user_id = :user_id LIMIT 1')
    : $pdo->prepare('SELECT * FROM orders WHERE order_code = :ref AND user_id = :user_id LIMIT 1');
$orderStmt->execute(['ref' => (string) $orderRef, 'user_id' => $customer['id']]);
$order = $orderStmt->fetch();

if (!$order) {
    send_cancel_json(['success' => false, 'message' => 'Không tìm thấy đơn hàng của bạn.'], 404);
}

$pdo->beginTransaction();
$orderLock = $pdo->prepare('SELECT * FROM orders WHERE id = :id AND user_id = :uid FOR UPDATE');
$orderLock->execute(['id' => $order['id'], 'uid' => $customer['id']]);
$order = $orderLock->fetch();
if (!$order) { $pdo->rollBack(); send_cancel_json(['success' => false, 'message' => 'Không tìm thấy đơn hàng.'], 404); }
$shopLock = $pdo->prepare('SELECT status FROM seller_order_status WHERE order_id = :id FOR UPDATE');
$shopLock->execute(['id' => $order['id']]);
foreach ($shopLock->fetchAll(PDO::FETCH_COLUMN) as $shopStatus) {
    if (in_array($shopStatus, ['shipping', 'delivered', 'completed', 'cancelled'], true)) {
        $pdo->rollBack();
        send_cancel_json(['success' => false, 'message' => 'Shop đã xử lý đơn. Vui lòng liên hệ hỗ trợ hủy.'], 409);
    }
}
$currentOrderStatus = strtolower((string) ($order['order_status'] ?? 'pending'));
$currentPaymentStatus = strtolower((string) ($order['payment_status'] ?? 'unpaid'));

if ($currentOrderStatus === 'cancelled') {
    $pdo->rollBack(); send_cancel_json(['success' => true, 'message' => 'Đơn hàng đã được hủy.', 'paymentStatus' => $currentPaymentStatus]);
}

if (in_array($currentOrderStatus, ['shipping', 'delivered', 'completed', 'returned'], true)) {
    $pdo->rollBack();
    send_cancel_json(['success' => false, 'message' => 'Đơn hàng đã giao hoặc đang vận chuyển, không thể hủy trực tiếp.'], 409);
}

$dbOrderId = (int) $order['id'];
$finalAmount = (float) ($order['final_amount'] ?? 0);
$refundId = null;
$refundedToPaypal = false;
$refundDebug = null;
$nextPaymentStatus = $currentPaymentStatus;

$isPaid = in_array($currentPaymentStatus, ['paid', 'completed', 'success'], true);

if ($isPaid) {
    $gatewayStmt = $pdo->prepare('SELECT gateway FROM transactions WHERE order_id = :id ORDER BY id DESC LIMIT 1');
    $gatewayStmt->execute(['id' => $dbOrderId]);
    if (strtolower((string) $gatewayStmt->fetchColumn()) !== 'paypal') {
        $pdo->rollBack();
        send_cancel_json(['success' => false, 'message' => 'Phương thức này chưa hỗ trợ hoàn tiền tự động. Vui lòng liên hệ hỗ trợ hủy và hoàn tiền.'], 409);
    }
    $txId = null;
    $txCurrency = 'USD';
    $txAmount = null;

    try {
        $tStmt = $pdo->prepare(
            'SELECT transaction_id, amount, currency
             FROM transactions
             WHERE order_id = :oid AND status = "success"
             ORDER BY id DESC LIMIT 1'
        );
        $tStmt->execute(['oid' => $dbOrderId]);
        $tRow = $tStmt->fetch();
        if ($tRow && !empty($tRow['transaction_id'])) {
            $txId = trim((string) $tRow['transaction_id']);
            $txCurrency = strtoupper((string) ($tRow['currency'] ?? 'USD'));
            $txAmount = isset($tRow['amount']) ? (float) $tRow['amount'] : null;
        }
    } catch (\Throwable $e) {
    }

    if (!$txId) {
        try {
            $pStmt = $pdo->prepare('SELECT transaction_id FROM payments WHERE order_id = :oid ORDER BY id DESC LIMIT 1');
            $pStmt->execute(['oid' => $dbOrderId]);
            $pRow = $pStmt->fetch();
            if ($pRow && !empty($pRow['transaction_id'])) {
                $txId = trim((string) $pRow['transaction_id']);
            }
        } catch (\Throwable $e) {
        }
    }

    $upperTx = strtoupper((string) $txId);
    $isSimulatedTx = !$txId
        || str_starts_with($upperTx, 'PAYPAL-SB')
        || str_starts_with($upperTx, 'CAP-SB')
        || str_starts_with($upperTx, 'REF-LOCAL')
        || str_starts_with($upperTx, 'REF-SB');

    $clientId = cancel_env_val('PAYPAL_CLIENT_ID');
    $secret = cancel_env_val('PAYPAL_SECRET', 'PAYPAL_CLIENT_SECRET');
    $paypalEnv = strtolower(cancel_env_val('PAYPAL_ENV', 'PAYPAL_MODE') ?: 'sandbox');
    $paypalBaseUrl = $paypalEnv === 'live'
        ? 'https://api-m.paypal.com'
        : 'https://api-m.sandbox.paypal.com';

    if (!$isSimulatedTx && $txId !== null) {
        $refundRes = refund_paypal_capture(
            $paypalBaseUrl,
            $clientId,
            $secret,
            $txId,
            $txCurrency === 'USD' ? $txAmount : null,
            $txCurrency,
            $reason
        );

        if (!$refundRes['ok']) {
            send_cancel_json([
                'success' => false,
                'message' => 'Hoàn tiền PayPal thất bại: ' . $refundRes['message'],
                'refundedToPaypal' => false,
                'refundDebug' => "PayPal từ chối refund cho txId={$txId}: {$refundRes['message']}",
            ], 502);
        }

        $refundId = (string) $refundRes['refundId'];
        $refundedToPaypal = true;
        $nextPaymentStatus = 'refunded';
        $refundDebug = "Đã hoàn tiền thành công qua PayPal Sandbox (captureId=" . ($refundRes['captureIdUsed'] ?? $txId) . ").";
    } else {
        $pdo->rollBack();
        send_cancel_json(['success' => false, 'message' => 'Thiếu giao dịch hợp lệ để hoàn tiền. Vui lòng liên hệ hỗ trợ.'], 409);
    }
}

try {
    $lock = $pdo->prepare('SELECT id, order_status, payment_status FROM orders WHERE id = :id AND user_id = :uid LIMIT 1 FOR UPDATE');
    $lock->execute(['id' => $dbOrderId, 'uid' => $customer['id']]);
    $lockedOrder = $lock->fetch();
    if (!$lockedOrder || strtolower((string) $lockedOrder['order_status']) === 'cancelled') {
        throw new \RuntimeException('Đơn hàng đã được xử lý hoặc không còn hợp lệ để hủy.');
    }

    $updOrder = $pdo->prepare(
        'UPDATE orders
         SET order_status = :order_status,
             payment_status = :payment_status,
             updated_at = NOW()
         WHERE id = :id AND user_id = :uid'
    );
    $updOrder->execute([
        'order_status' => 'cancelled',
        'payment_status' => $nextPaymentStatus,
        'id' => $dbOrderId,
        'uid' => $customer['id'],
    ]);

    restore_order_stock_if_possible($pdo, $dbOrderId);

    if ($nextPaymentStatus === 'refunded') {
        try {
            $pdo->prepare(
                'UPDATE payments
                 SET status = :status,
                     updated_at = NOW()
                 WHERE order_id = :oid'
            )->execute([
                'status' => 'refunded',
                'oid' => $dbOrderId,
            ]);
        } catch (\Throwable $e) {
            try {
                $pdo->prepare('UPDATE payments SET status = :status WHERE order_id = :oid')->execute([
                    'status' => 'refunded',
                    'oid' => $dbOrderId,
                ]);
            } catch (\Throwable $e2) {
            }
        }

        try {
            $pdo->prepare(
                'INSERT INTO transactions (order_id, gateway, transaction_id, amount, currency, payer_email, status, created_at)
                 VALUES (:order_id, :gateway, :transaction_id, :amount, :currency, :payer_email, :status, NOW())'
            )->execute([
                'order_id' => $dbOrderId,
                'gateway' => 'PayPal Refund',
                'transaction_id' => $refundId,
                'amount' => $finalAmount,
                'currency' => 'VND',
                'payer_email' => (string) ($customer['email'] ?? ''),
                'status' => 'refunded',
            ]);
        } catch (\Throwable $e) {
        }
    }

    $pdo->commit();

    send_cancel_json([
        'success' => true,
        'message' => $nextPaymentStatus === 'refunded'
            ? ($refundedToPaypal
                ? 'Hủy đơn thành công và đã gửi lệnh hoàn tiền về PayPal!'
                : 'Hủy đơn thành công và đã cập nhật trạng thái hoàn tiền cho đơn hàng!')
            : 'Hủy đơn hàng thành công!',
        'orderId' => $dbOrderId,
        'orderCode' => $order['order_code'] ?? null,
        'orderStatus' => 'cancelled',
        'paymentStatus' => $nextPaymentStatus,
        'refundId' => $refundId,
        'refundedToPaypal' => $refundedToPaypal,
        'refundDebug' => $refundDebug,
    ]);
} catch (\Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    send_cancel_json([
        'success' => false,
        'message' => 'Lỗi khi cập nhật hủy đơn hàng: ' . $e->getMessage(),
    ], 500);
}
