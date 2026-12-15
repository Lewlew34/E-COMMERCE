-- Run once on an existing database before deploying voucher endpoints.
CREATE TABLE coupons (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  owner_type ENUM('admin','seller') NOT NULL,
  seller_id INT NULL,
  discount_type ENUM('percent','fixed') NOT NULL,
  discount_value DECIMAL(18,2) NOT NULL,
  max_discount DECIMAL(18,2) NULL,
  min_subtotal DECIMAL(18,2) NOT NULL DEFAULT 0,
  usage_limit INT NOT NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_coupons_seller FOREIGN KEY (seller_id) REFERENCES users(id),
  INDEX idx_coupons_listing (is_active, starts_at, ends_at),
  INDEX idx_coupons_seller (seller_id)
);

CREATE TABLE coupon_usages (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  coupon_id INT NOT NULL,
  order_id INT NOT NULL,
  user_id INT NOT NULL,
  discount_amount DECIMAL(18,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_coupon_order (order_id),
  INDEX idx_coupon_usages_coupon (coupon_id),
  CONSTRAINT fk_coupon_usages_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id),
  CONSTRAINT fk_coupon_usages_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_coupon_usages_user FOREIGN KEY (user_id) REFERENCES users(id)
);

ALTER TABLE orders
  ADD COLUMN coupon_code VARCHAR(40) NULL AFTER total_amount,
  ADD COLUMN discount_amount DECIMAL(18,2) NOT NULL DEFAULT 0 AFTER coupon_code;
