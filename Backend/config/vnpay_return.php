<?php
declare(strict_types=1);

// Keep the legacy return URL working while using the shared VNPay
// configuration and callback signature/order handling.
require_once dirname(__DIR__) . '/api/vnpay_callback.php';
