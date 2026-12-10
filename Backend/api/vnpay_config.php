<?php
declare(strict_types=1);

date_default_timezone_set('Asia/Ho_Chi_Minh');

require_once dirname(__DIR__) . '/config/env.php';

// VNPay Sandbox credentials and URLs are configured locally in the root .env file.
$vnp_TmnCode = trim((string) ($_ENV['VNPAY_TMN_CODE'] ?? ''));
$vnp_HashSecret = trim((string) ($_ENV['VNPAY_HASH_SECRET'] ?? ''));
$vnp_Url = trim((string) ($_ENV['VNPAY_URL'] ?? ''));
if ($vnp_Url === '') {
    $vnp_Url = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
}

$vnp_Returnurl = trim((string) ($_ENV['VNPAY_RETURN_URL'] ?? ''));
$vnp_FrontendUrl = rtrim(trim((string) ($_ENV['FRONTEND_URL'] ?? 'http://localhost:3000')), '/');
