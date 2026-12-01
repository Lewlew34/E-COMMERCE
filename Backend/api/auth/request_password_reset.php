<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';
require_once dirname(__DIR__, 2) . '/core/SmtpMailer.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    json_error('Phương thức yêu cầu không hợp lệ.', 405);
}

$body = get_json_body();
$email = filter_var(strtolower(trim((string) ($body['email'] ?? ''))), FILTER_VALIDATE_EMAIL);
if (!$email) {
    json_error('Vui lòng nhập địa chỉ email hợp lệ.', 422);
}

$mailConfig = require dirname(__DIR__, 2) . '/config/mail.php';
$mailConfigured = trim((string) ($mailConfig['host'] ?? '')) !== ''
    && (int) ($mailConfig['port'] ?? 0) > 0
    && trim((string) ($mailConfig['username'] ?? '')) !== ''
    && trim((string) ($mailConfig['password'] ?? '')) !== ''
    && filter_var((string) ($mailConfig['from_address'] ?? ''), FILTER_VALIDATE_EMAIL) !== false
    && in_array(strtolower((string) ($mailConfig['encryption'] ?? '')), ['tls', 'ssl'], true);
if (!$mailConfigured) {
    json_error('Dịch vụ gửi email chưa được cấu hình đầy đủ. Vui lòng liên hệ quản trị viên.', 503);
}

$pdo = get_db_connection();
$emailHash = hash('sha256', $email);
$ipHash = hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
$genericMessage = 'Nếu email này có tài khoản, mã xác minh sẽ được gửi tới hộp thư. Hãy kiểm tra cả thư mục spam.';
$requestId = null;

try {
    $pdo->beginTransaction();
    $pdo->exec("DELETE FROM password_reset_otps WHERE created_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)");

    $pairCount = $pdo->prepare(
        'SELECT COUNT(*) FROM password_reset_otps
         WHERE email_hash = :email_hash AND ip_hash = :ip_hash
           AND created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)'
    );
    $pairCount->execute(['email_hash' => $emailHash, 'ip_hash' => $ipHash]);
    $ipCount = $pdo->prepare(
        'SELECT COUNT(*) FROM password_reset_otps
         WHERE ip_hash = :ip_hash AND created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)'
    );
    $ipCount->execute(['ip_hash' => $ipHash]);
    $lastRequest = $pdo->prepare(
        'SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS age_seconds FROM password_reset_otps
         WHERE email_hash = :email_hash AND ip_hash = :ip_hash
         ORDER BY id DESC LIMIT 1'
    );
    $lastRequest->execute(['email_hash' => $emailHash, 'ip_hash' => $ipHash]);
    $lastRequestAge = $lastRequest->fetchColumn();

    if ((int) $pairCount->fetchColumn() >= 3 || (int) $ipCount->fetchColumn() >= 10) {
        $pdo->rollBack();
        json_error('Đã vượt quá số lần yêu cầu mã. Vui lòng thử lại sau.', 429);
    }
    if ($lastRequestAge !== false && (int) $lastRequestAge < 60) {
        $pdo->rollBack();
        json_error('Vui lòng đợi ít nhất 60 giây trước khi yêu cầu mã mới.', 429);
    }

    $userStmt = $pdo->prepare('SELECT id, email, full_name FROM users WHERE email = :email LIMIT 1');
    $userStmt->execute(['email' => $email]);
    $user = $userStmt->fetch();

    $otp = $user ? str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT) : null;
    $insert = $pdo->prepare(
        'INSERT INTO password_reset_otps (user_id, email_hash, ip_hash, otp_hash, expires_at)
         VALUES (:user_id, :email_hash, :ip_hash, :otp_hash,
                 IF(:has_otp = 1, DATE_ADD(NOW(), INTERVAL 10 MINUTE), NULL))'
    );
    $insert->execute([
        'user_id' => $user ? (int) $user['id'] : null,
        'email_hash' => $emailHash,
        'ip_hash' => $ipHash,
        'otp_hash' => $otp === null ? null : password_hash($otp, PASSWORD_DEFAULT),
        'has_otp' => $otp === null ? 0 : 1,
    ]);
    $requestId = (int) $pdo->lastInsertId();
    $pdo->commit();
} catch (Throwable $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Password reset email request failed: ' . get_class($error));
    json_error('Không thể xử lý yêu cầu lúc này. Vui lòng thử lại sau.', 503);
}

if ($user && $otp !== null) {
    try {
        $mailer = new SmtpMailer($mailConfig);
        $mailer->send(
            $email,
            'Mã xác minh đặt lại mật khẩu',
            "Xin chào " . (string) $user['full_name'] . ",\n\n"
                . "Mã xác minh đặt lại mật khẩu của bạn là: {$otp}\n"
                . "Mã có hiệu lực trong 10 phút và chỉ sử dụng được một lần.\n\n"
                . "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này."
        );
    } catch (Throwable $error) {
        try {
            $pdo->prepare('UPDATE password_reset_otps SET consumed_at = NOW(), otp_hash = NULL WHERE id = :id')
                ->execute(['id' => $requestId]);
        } catch (Throwable) {
            // Keep the response generic even if cleanup after an SMTP failure fails.
        }
        error_log('Password reset delivery failed: ' . get_class($error));
    }
}

json_success(null, $genericMessage);
