<?php
declare(strict_types=1);

/**
 * Đọc và nạp biến môi trường từ file .env cho Backend/TechMart.
 * Ưu tiên file .env đầu tiên hợp lệ tìm thấy để tránh file cũ ở thư mục khác ghi đè.
 */
function load_project_env(): void
{
    static $loaded = false;
    if ($loaded) {
        return;
    }

    $candidatePaths = [
        dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'Backend' . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'TechMart' . DIRECTORY_SEPARATOR . '.env',
    ];

    foreach (array_unique($candidatePaths) as $envPath) {
        if (!is_file($envPath)) {
            continue;
        }

        // Use file() as the read check; is_readable() may report false on some
        // Windows PHP setups even when the process can read the file.
        $lines = @file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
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

            [$key, $rawValue] = explode('=', $trimmed, 2);
            $key = trim($key);
            if ($key === '') {
                continue;
            }

            $value = trim($rawValue);
            if ($value !== '' && !str_starts_with($value, '"') && !str_starts_with($value, "'")) {
                $hashPos = strpos($value, ' #');
                if ($hashPos !== false) {
                    $value = rtrim(substr($value, 0, $hashPos));
                }
            }
            $value = trim($value, " \t\n\r\0\x0B\"'");

            $_ENV[$key] = $value;
            $_SERVER[$key] = $value;
            putenv("$key=$value");
        }

        $loaded = true;
        return;
    }
}

load_project_env();
