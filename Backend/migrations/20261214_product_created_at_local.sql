ALTER TABLE `products`
  ADD COLUMN `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER `status`,
  ADD INDEX `idx_products_created_at` (`created_at`, `id`);
