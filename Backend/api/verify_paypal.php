<?php
declare(strict_types=1);

$paypalAllowedOrigins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
];
$paypalOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($paypalOrigin !== '' && in_array($paypalOrigin, $paypalAllowedOrigins, true)) {
    header("Access-Control-Allow-Origin: $paypalOrigin");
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
require_once dirname(__DIR__) . '/core/cart_service.php';

ini_set('display_errors', '0');
error_reporting(E_ALL & ~E_DEPRECATED & ~E_USER_DEPRECATED);

function send_paypal_json(array $payload, int $statusCode = 200): void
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
    send_paypal_json([
        'success' => false,
        'message' => "Lỗi PHP ($file:$line): $message",
    ], 500);
});

set_exception_handler(static function (\Throwable $e): void {
    send_paypal_json([
        'success' => false,
        'message' => 'Lỗi hệ thống khi xác thực PayPal: ' . $e->getMessage(),
    ], 500);
});

function load_paypal_dotenv_all(): void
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

load_paypal_dotenv_all();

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
    send_paypal_json([
        'success' => false,
        'message' => 'Không tìm thấy file database.php tại các đường dẫn dự kiến.',
    ], 500);
}

function resolve_paypal_pdo(): PDO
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

function paypal_env_val(string ...$keys): string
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

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    send_paypal_json(['success' => false, 'message' => 'Phương thức không hỗ trợ.'], 405);
}

$customer = require_customer();

$rawBody = file_get_contents('php://input');
$input = json_decode((string) $rawBody, true);
if (!is_array($input)) {
    $input = $_POST;
}

$paypalOrderId = trim((string) ($input['orderID'] ?? $input['paypalOrderId'] ?? ''));
$sdkCaptureIdInput = trim((string) ($input['captureId'] ?? ''));
$internalOrderRef = $input['internalOrderId'] ?? ($input['orderId'] ?? ($input['orderCode'] ?? null));
$buyerEmailInput = trim((string) ($input['buyerEmail'] ?? ''));

if ($paypalOrderId === '') {
    send_paypal_json(['success' => false, 'message' => 'Thiếu mã giao dịch PayPal (orderID).'], 422);
}

if ($internalOrderRef === null || trim((string) $internalOrderRef) === '') {
    send_paypal_json(['success' => false, 'message' => 'Thiếu mã đơn hàng cần xác thực.'], 422);
}

$pdo = resolve_paypal_pdo();
$customerStatus = $pdo->prepare('SELECT role, status FROM users WHERE id = :id LIMIT 1');
$customerStatus->execute(['id' => $customer['id']]);
$customerRecord = $customerStatus->fetch();
if (!$customerRecord || $customerRecord['role'] !== 'customer' || $customerRecord['status'] !== 'active') {
    send_paypal_json(['success' => false, 'message' => 'Tài khoản khách hàng hiện không hoạt động.'], 403);
}

$orderStmt = ctype_digit((string) $internalOrderRef)
    ? $pdo->prepare('SELECT id, order_code, final_amount, payment_status, order_status FROM orders WHERE id = :ref AND user_id = :user_id LIMIT 1')
    : $pdo->prepare('SELECT id, order_code, final_amount, payment_status, order_status FROM orders WHERE order_code = :ref AND user_id = :user_id LIMIT 1');
$orderStmt->execute(['ref' => (string) $internalOrderRef, 'user_id' => $customer['id']]);
$ownedOrder = $orderStmt->fetch();
if (!$ownedOrder) {
    send_paypal_json(['success' => false, 'message' => 'Không tìm thấy đơn hàng của bạn.'], 404);
}
if ($ownedOrder['payment_status'] !== 'pending' || $ownedOrder['order_status'] !== 'pending') {
    send_paypal_json(['success' => false, 'message' => 'Đơn hàng không còn đủ điều kiện thanh toán.'], 409);
}

$clientId = paypal_env_val('PAYPAL_CLIENT_ID');
$secret = paypal_env_val('PAYPAL_SECRET', 'PAYPAL_CLIENT_SECRET');
$paypalEnv = strtolower(paypal_env_val('PAYPAL_ENV', 'PAYPAL_MODE') ?: 'sandbox');
$paypalBaseUrl = $paypalEnv === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';

$appEnv = strtolower(paypal_env_val('APP_ENV') ?: 'development');
$localSimulationEnabled = filter_var(
    paypal_env_val('PAYPAL_LOCAL_SIMULATION') ?: 'false',
    FILTER_VALIDATE_BOOLEAN
);
$upperOrderId = strtoupper($paypalOrderId);
$isLocalSandboxSim = str_starts_with($upperOrderId, 'PAYPAL-SB-') || str_starts_with($upperOrderId, 'PAYPAL-SBX-');

$payerEmail = $buyerEmailInput !== '' ? $buyerEmailInput : 'sb-vlewv54170525@personal.example.com';
$grossAmount = max(1, round((float) $ownedOrder['final_amount'] / 25000, 2));
$currency = 'USD';
$captureId = $sdkCaptureIdInput !== '' ? $sdkCaptureIdInput : $paypalOrderId;
$customRef = null;

function paypal_http_request(
    string $url,
    string $method,
    array $headers = [],
    ?string $body = null,
    ?string $basicAuth = null
): array {
    $method = strtoupper($method);

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        $options = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
        ];
        if ($body !== null) {
            $options[CURLOPT_POSTFIELDS] = $body;
        }
        if ($basicAuth !== null) {
            $options[CURLOPT_USERPWD] = $basicAuth;
            $options[CURLOPT_HTTPAUTH] = CURLAUTH_BASIC;
        }

        curl_setopt_array($ch, $options);
        $response = curl_exec($ch);
        $error = $response === false ? curl_error($ch) : '';
        $statusCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);

        return [
            'body' => $response === false ? '' : (string) $response,
            'http' => $statusCode,
            'error' => $error,
            'transport' => 'cURL',
        ];
    }

    if ($basicAuth !== null) {
        $headers[] = 'Authorization: Basic ' . base64_encode($basicAuth);
    }
    $httpOptions = [
        'method' => $method,
        'header' => implode("\r\n", $headers),
        'ignore_errors' => true,
        'timeout' => 20,
    ];
    if ($body !== null) {
        $httpOptions['content'] = $body;
    }

    $context = stream_context_create([
        'http' => $httpOptions,
        'ssl' => [
            'verify_peer' => true,
            'verify_peer_name' => true,
        ],
    ]);
    $response = @file_get_contents($url, false, $context);
    $statusCode = 0;
    $responseHeaders = function_exists('http_get_last_response_headers')
        ? (http_get_last_response_headers() ?? [])
        : ($http_response_header ?? []);
    foreach ($responseHeaders as $responseHeader) {
        if (preg_match('/^HTTP\/\S+\s+(\d{3})/', $responseHeader, $matches)) {
            $statusCode = (int) $matches[1];
        }
    }
    $error = '';
    if ($response === false) {
        $lastError = error_get_last();
        $error = (string) ($lastError['message'] ?? 'Không thể gửi yêu cầu HTTPS tới PayPal.');
    }

    return [
        'body' => $response === false ? '' : (string) $response,
        'http' => $statusCode,
        'error' => $error,
        'transport' => 'HTTPS streams',
    ];
}

if ($clientId === '' || $secret === '') {
    send_paypal_json([
        'success' => false,
        'message' => 'Chưa cấu hình PAYPAL_CLIENT_ID và PAYPAL_SECRET trên backend.',
    ], 500);
}

$verifyRealOrder = static function () use (
    $paypalBaseUrl,
    $clientId,
    $secret,
    $paypalOrderId,
    $ownedOrder,
    $sdkCaptureIdInput,
    &$payerEmail,
    &$grossAmount,
    &$currency,
    &$captureId,
    &$customRef
): array {
    $tokenResponse = paypal_http_request(
        "$paypalBaseUrl/v1/oauth2/token",
        'POST',
        [
            'Accept: application/json',
            'Accept-Language: en_US',
            'Content-Type: application/x-www-form-urlencoded',
        ],
        'grant_type=client_credentials',
        "$clientId:$secret"
    );
    $tokenRaw = $tokenResponse['body'];
    $httpCode = (int) $tokenResponse['http'];

    if ($tokenResponse['error'] !== '' || $httpCode === 0 || $httpCode >= 400) {
        $detail = $tokenResponse['error'] !== ''
            ? $tokenResponse['transport'] . ': ' . $tokenResponse['error']
            : "HTTP $httpCode ($tokenRaw)";
        return ['ok' => false, 'http' => $httpCode, 'message' => "Không thể kết nối tới cổng thanh toán PayPal ($detail)."];
    }

    $tokenData = json_decode((string) $tokenRaw, true);
    $accessToken = $tokenData['access_token'] ?? null;
    if (!is_string($accessToken) || $accessToken === '') {
        return ['ok' => false, 'http' => 502, 'message' => 'Không nhận được access token từ PayPal.'];
    }

    $orderResponse = paypal_http_request(
        "$paypalBaseUrl/v2/checkout/orders/" . rawurlencode($paypalOrderId),
        'GET',
        [
            'Content-Type: application/json',
            "Authorization: Bearer $accessToken",
        ],
    );
    $orderRaw = $orderResponse['body'];
    $orderHttpCode = (int) $orderResponse['http'];

    if ($orderResponse['error'] !== '' || $orderHttpCode === 0 || $orderHttpCode >= 400) {
        $detail = $orderResponse['error'] !== ''
            ? $orderResponse['transport'] . ': ' . $orderResponse['error']
            : "HTTP $orderHttpCode";
        return ['ok' => false, 'http' => 502, 'message' => "Không thể xác thực chi tiết giao dịch với PayPal ($detail)."];
    }

    $orderDetails = json_decode((string) $orderRaw, true);
    $paypalStatus = strtoupper((string) ($orderDetails['status'] ?? ''));

    if ($paypalStatus !== 'COMPLETED') {
        return ['ok' => false, 'http' => 400, 'message' => 'Giao dịch chưa hoàn tất hoặc chưa được xác nhận thành công trên PayPal.'];
    }

    $payerEmail = (string) ($orderDetails['payer']['email_address'] ?? $payerEmail);
    $purchaseUnit = $orderDetails['purchase_units'][0] ?? [];
    $grossAmount = (float) ($purchaseUnit['amount']['value'] ?? 0);
    $currency = strtoupper((string) ($purchaseUnit['amount']['currency_code'] ?? 'USD'));
    $realCaptureId = (string) ($purchaseUnit['payments']['captures'][0]['id'] ?? '');
    $captureId = $realCaptureId !== '' ? $realCaptureId : ($sdkCaptureIdInput !== '' ? $sdkCaptureIdInput : $paypalOrderId);
    $customRef = $purchaseUnit['custom_id']
        ?? ($purchaseUnit['invoice_id'] ?? ($purchaseUnit['reference_id'] ?? null));

    if ($customRef !== null && $customRef !== '' && !in_array((string) $customRef, [(string) $ownedOrder['id'], (string) $ownedOrder['order_code']], true)) {
        return ['ok' => false, 'http' => 409, 'message' => 'Giao dịch PayPal không khớp với đơn hàng cần thanh toán.'];
    }

    $expectedUsd = max(1, round((float) $ownedOrder['final_amount'] / 25000, 2));
    if ($currency !== 'USD' || abs($grossAmount - $expectedUsd) > 0.01) {
        return ['ok' => false, 'http' => 409, 'message' => 'Số tiền PayPal không khớp với tổng tiền đơn hàng.'];
    }

    return ['ok' => true];
};

if ($isLocalSandboxSim && $localSimulationEnabled && $paypalEnv !== 'live' && $appEnv !== 'production') {
    $captureId = 'CAP-SB-' . substr(strtoupper(sha1($paypalOrderId . '|' . $ownedOrder['id'])), 0, 12);
} else {
    $res = $verifyRealOrder();
    if (!$res['ok']) {
        send_paypal_json([
            'success' => false,
            'message' => $res['message'],
        ], ((int) ($res['http'] ?? 502) === 400 || (int) ($res['http'] ?? 502) === 409) ? (int) $res['http'] : 502);
    }
}

$pdo->beginTransaction();

try {
    $lockOrder = $pdo->prepare(
        'SELECT id, order_code, final_amount, payment_status, order_status
         FROM orders WHERE id = :id AND user_id = :user_id LIMIT 1 FOR UPDATE'
    );
    $lockOrder->execute(['id' => (int) $ownedOrder['id'], 'user_id' => $customer['id']]);
    $orderRow = $lockOrder->fetch();
    if (!$orderRow || $orderRow['payment_status'] !== 'pending' || $orderRow['order_status'] !== 'pending') {
        throw new \RuntimeException('Đơn hàng đã thay đổi hoặc không còn đủ điều kiện thanh toán.');
    }

    $dbOrderId = (int) $orderRow['id'];
    $amountToSave = (float) $orderRow['final_amount'];
    $nextOrderStatus = ($orderRow['order_status'] === 'pending') ? 'confirmed' : (string) $orderRow['order_status'];
    $updOrder = $pdo->prepare(
        'UPDATE orders
         SET payment_status = :payment_status,
             order_status = :order_status,
             updated_at = NOW()
         WHERE id = :id AND user_id = :user_id'
    );
    $updOrder->execute([
        'payment_status' => 'paid',
        'order_status' => $nextOrderStatus,
        'id' => $dbOrderId,
        'user_id' => $customer['id'],
    ]);

    remove_order_quantities_from_cart($pdo, (int) $customer['id'], $dbOrderId);

    try {
        $payCheck = $pdo->prepare('SELECT id FROM payments WHERE order_id = :order_id ORDER BY id DESC LIMIT 1');
        $payCheck->execute(['order_id' => $dbOrderId]);
        $existingPay = $payCheck->fetch();

        if ($existingPay) {
            $pdo->prepare(
                'UPDATE payments
                 SET payment_method = :method,
                     status = :status,
                     transaction_id = :tx_id,
                     amount = :amount,
                     paid_at = NOW()
                 WHERE id = :id'
            )->execute([
                'method' => 'PAYPAL',
                'status' => 'paid',
                'tx_id' => $captureId,
                'amount' => $amountToSave,
                'id' => (int) $existingPay['id'],
            ]);
        } else {
            $pdo->prepare(
                'INSERT INTO payments (order_id, payment_method, amount, status, transaction_id, paid_at)
                 VALUES (:order_id, :method, :amount, :status, :tx_id, NOW())'
            )->execute([
                'order_id' => $dbOrderId,
                'method' => 'PAYPAL',
                'amount' => $amountToSave,
                'status' => 'paid',
                'tx_id' => $captureId,
            ]);
        }
    } catch (\Throwable $e) {
    }

    try {
        $transStmt = $pdo->prepare(
            'INSERT INTO transactions (order_id, gateway, transaction_id, amount, currency, payer_email, status, created_at)
             VALUES (:order_id, :gateway, :transaction_id, :amount, :currency, :payer_email, :status, NOW())'
        );
        $transStmt->execute([
            'order_id' => $dbOrderId,
            'gateway' => 'PayPal',
            'transaction_id' => $captureId,
            'amount' => $grossAmount > 0 ? $grossAmount : $amountToSave,
            'currency' => $currency,
            'payer_email' => $payerEmail,
            'status' => 'success',
        ]);
    } catch (\Throwable $e) {
    }

    $pdo->commit();

    send_paypal_json([
        'success' => true,
        'message' => 'Xác thực thanh toán PayPal thành công từ Backend!',
        'orderID' => $paypalOrderId,
        'captureId' => $captureId,
        'orderId' => $dbOrderId,
        'orderCode' => $orderRow['order_code'],
        'paymentStatus' => 'paid',
    ]);
} catch (\Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    send_paypal_json([
        'success' => false,
        'message' => 'Lỗi lưu dữ liệu thanh toán PayPal vào hệ thống: ' . $e->getMessage(),
    ], 500);
}