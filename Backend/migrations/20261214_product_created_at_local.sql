-- Chạy một lần trên database local techecommercedb đang thiếu cột created_at.
-- Không chạy trên Alwaysdata nếu cột này đã tồn tại.
ALTER TABLE `products`
  ADD COLUMN `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER `status`,
  ADD INDEX `idx_products_created_at` (`created_at`, `id`);
