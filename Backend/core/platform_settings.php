<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';

function get_platform_settings(): array
{
    try {
        $row = get_db_connection()->query('SELECT * FROM platform_settings WHERE id = 1')->fetch(PDO::FETCH_ASSOC);
        if ($row) return ['configured' => true, ...$row];
    } catch (PDOException $error) {
        if ($error->getCode() !== '42S02') throw $error;
    }
    return [
        'configured' => false, 'platform_name' => 'LHK Tech Platform', 'support_hotline' => '1900 8888',
        'support_email' => 'hotro@lhktech.vn', 'commission_rate' => 5,
        'maintenance_mode' => 0, 'allow_cod' => 1, 'allow_bank' => 1, 'allow_credit' => 1,
        'showroom_json' => null,
    ];
}
