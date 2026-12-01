<?php
declare(strict_types=1);

/** Minimal authenticated SMTP sender for plain-text transactional email. */
final class SmtpMailer
{
    private $socket = null;

    public function __construct(private readonly array $config)
    {
    }

    public function send(string $to, string $subject, string $body): void
    {
        $host = trim((string) ($this->config['host'] ?? ''));
        $port = (int) ($this->config['port'] ?? 587);
        $username = (string) ($this->config['username'] ?? '');
        $password = (string) ($this->config['password'] ?? '');
        $encryption = strtolower(trim((string) ($this->config['encryption'] ?? 'tls')));
        $fromAddress = trim((string) ($this->config['from_address'] ?? ''));
        $fromName = trim((string) ($this->config['from_name'] ?? 'LHK Tech'));

        if ($host === '' || $port < 1 || $port > 65535 || $username === '' || $password === ''
            || !filter_var($to, FILTER_VALIDATE_EMAIL) || !filter_var($fromAddress, FILTER_VALIDATE_EMAIL)
            || !in_array($encryption, ['tls', 'ssl'], true)
            || preg_match('/[\r\n]/', $fromName)) {
            throw new RuntimeException('SMTP chưa được cấu hình hợp lệ.');
        }

        $transport = $encryption === 'ssl' ? 'ssl://' : 'tcp://';
        $errorCode = 0;
        $errorMessage = '';
        $this->socket = @stream_socket_client(
            $transport . $host . ':' . $port,
            $errorCode,
            $errorMessage,
            10,
            STREAM_CLIENT_CONNECT
        );
        if (!is_resource($this->socket)) {
            throw new RuntimeException('Không kết nối được máy chủ SMTP.');
        }

        try {
            stream_set_timeout($this->socket, 10);
            $this->expect([220]);
            $domain = preg_replace('/[^A-Za-z0-9.-]/', '', (string) ($_SERVER['SERVER_NAME'] ?? 'localhost')) ?: 'localhost';
            $this->command('EHLO ' . $domain, [250]);

            if ($encryption === 'tls') {
                $this->command('STARTTLS', [220]);
                $cryptoEnabled = @stream_socket_enable_crypto($this->socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
                if ($cryptoEnabled !== true) {
                    throw new RuntimeException('Không thiết lập được TLS cho SMTP.');
                }
                $this->command('EHLO ' . $domain, [250]);
            }

            $this->command('AUTH LOGIN', [334]);
            $this->command(base64_encode($username), [334]);
            $this->command(base64_encode($password), [235]);
            $this->command('MAIL FROM:<' . $fromAddress . '>', [250]);
            $this->command('RCPT TO:<' . $to . '>', [250, 251]);
            $this->command('DATA', [354]);

            $encodedName = '=?UTF-8?B?' . base64_encode($fromName) . '?=';
            $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
            $headers = [
                'From: ' . $encodedName . ' <' . $fromAddress . '>',
                'To: <' . $to . '>',
                'Subject: ' . $encodedSubject,
                'MIME-Version: 1.0',
                'Content-Type: text/plain; charset=UTF-8',
                'Content-Transfer-Encoding: 8bit',
            ];
            $message = implode("\r\n", $headers) . "\r\n\r\n" . $body;
            $message = str_replace(["\r\n", "\r"], "\n", $message);
            $message = str_replace("\n", "\r\n", $message);
            $message = preg_replace('/(^|\r\n)\./', '$1..', $message) ?? $message;
            $this->write($message . "\r\n.\r\n");
            $this->expect([250]);
            $this->command('QUIT', [221]);
        } finally {
            if (is_resource($this->socket)) {
                fclose($this->socket);
            }
            $this->socket = null;
        }
    }

    private function command(string $command, array $expectedCodes): void
    {
        $this->write($command . "\r\n");
        $this->expect($expectedCodes);
    }

    private function write(string $data): void
    {
        if (!is_resource($this->socket) || fwrite($this->socket, $data) === false) {
            throw new RuntimeException('Gửi dữ liệu tới máy chủ SMTP thất bại.');
        }
    }

    private function expect(array $expectedCodes): void
    {
        if (!is_resource($this->socket)) {
            throw new RuntimeException('Kết nối SMTP đã đóng.');
        }

        $lastLine = '';
        do {
            $line = fgets($this->socket, 515);
            if ($line === false) {
                throw new RuntimeException('Máy chủ SMTP không phản hồi.');
            }
            $lastLine = $line;
            $meta = stream_get_meta_data($this->socket);
            if (!empty($meta['timed_out'])) {
                throw new RuntimeException('Máy chủ SMTP hết thời gian phản hồi.');
            }
        } while (isset($line[3]) && $line[3] === '-');

        $code = (int) substr($lastLine, 0, 3);
        if (!in_array($code, $expectedCodes, true)) {
            throw new RuntimeException('Máy chủ SMTP từ chối thao tác.');
        }
    }
}
