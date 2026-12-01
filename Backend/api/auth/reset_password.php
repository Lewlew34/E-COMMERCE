<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/database.php';
require_once dirname(__DIR__, 2) . '/core/response.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    json_error('Phương thức yêu cầu không hợp lệ.', 405);
}

$body = get_json_body();
$email = filter_var(strtolower(trim((string) ($body['email'] ?? ''))), FILTER_VALIDATE_EMAIL);
$otp = trim((string) ($body['otp'] ?? ''));
$password = (string) ($body['password'] ?? '');

if (!$email || !preg_match('/^\d{6}$/', $otp)) {
    json_error('Email hoặc mã xác minh không hợp lệ.', 422);
}
if (strlen($password) < 6) {
    json_error('Mật khẩu mới cần có ít nhất 6 ký tự.', 422);
}

$pdo = get_db_connection();
$emailHash = hash('sha256', $email);
$ipHash = hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));

try {
    $pdo->beginTransaction();
    $attemptCount = $pdo->prepare(
        'SELECT COALESCE(SUM(attempts), 0) FROM password_reset_otps
         WHERE email_hash = :email_hash AND ip_hash = :ip_hash
           AND created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)'
    );
    $attemptCount->execute(['email_hash' => $emailHash, 'ip_hash' => $ipHash]);
    if ((int) $attemptCount->fetchColumn() >= 10) {
        $pdo->rollBack();
        json_error('Đã vượt quá số lần xác minh. Hãy yêu cầu mã mới sau.', 429);
    }

    $stmt = $pdo->prepare(
        'SELECT r.id, r.user_id, r.otp_hash, r.attempts, r.expires_at
         FROM password_reset_otps r
         JOIN users u ON u.id = r.user_id
         WHERE r.email_hash = :email_hash AND r.ip_hash = :ip_hash
           AND r.consumed_at IS NULL AND r.expires_at > NOW()
           AND r.otp_hash IS NOT NULL AND u.email = :email
         ORDER BY r.id DESC LIMIT 1 FOR UPDATE'
    );
    $stmt->execute(['email_hash' => $emailHash, 'ip_hash' => $ipHash, 'email' => $email]);
    $record = $stmt->fetch();

    if (!$record) {
        $pdo->rollBack();
        json_error('Mã xác minh không hợp lệ hoặc đã hết hạn. Hãy yêu cầu mã mới.', 400);
    }
    if ((int) $record['attempts'] >= 5) {
        $pdo->prepare('UPDATE password_reset_otps SET consumed_at = NOW() WHERE id = :id')
            ->execute(['id' => (int) $record['id']]);
        $pdo->commit();
        json_error('Mã đã vượt quá số lần nhập. Hãy yêu cầu mã mới.', 429);
    }

    if (!password_verify($otp, (string) $record['otp_hash'])) {
        $pdo->prepare('UPDATE password_reset_otps SET attempts = attempts + 1 WHERE id = :id')
            ->execute(['id' => (int) $record['id']]);
        $pdo->commit();
        json_error('Mã xác minh không hợp lệ hoặc đã hết hạn.', 400);
    }

    $update = $pdo->prepare('UPDATE users SET password_hash = :password_hash, updated_at = NOW() WHERE id = :user_id');
    $update->execute([
        'password_hash' => password_hash($password, PASSWORD_DEFAULT),
        'user_id' => (int) $record['user_id'],
    ]);
    $pdo->prepare('UPDATE password_reset_otps SET consumed_at = NOW() WHERE id = :id')
        ->execute(['id' => (int) $record['id']]);
    $pdo->prepare(
        'UPDATE password_reset_otps SET consumed_at = NOW()
         WHERE user_id = :user_id AND consumed_at IS NULL AND id <> :id'
    )->execute(['user_id' => (int) $record['user_id'], 'id' => (int) $record['id']]);
    $pdo->commit();
} catch (Throwable $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Password reset failed: ' . get_class($error));
    json_error('Không thể đặt lại mật khẩu lúc này. Vui lòng thử lại sau.', 500);
}

json_success(null, 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.');
