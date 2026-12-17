-- Persist the selected shipping method for new orders. Existing orders use standard.
ALTER TABLE `orders`
  ADD COLUMN `shipping_method` varchar(50) NOT NULL DEFAULT 'standard' AFTER `shipping_fee`;

-- Keep each seller's status transitions, including the actor and reason.
CREATE TABLE IF NOT EXISTS `seller_order_status_history` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `order_id` int(11) NOT NULL,
  `seller_id` int(11) NOT NULL,
  `old_status` varchar(50) NOT NULL,
  `new_status` varchar(50) NOT NULL,
  `changed_by` int(11) NOT NULL,
  `changed_by_role` varchar(30) NOT NULL DEFAULT 'seller',
  `reason` text DEFAULT NULL,
  `tracking_number` varchar(100) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_order_seller` (`order_id`, `seller_id`),
  KEY `idx_created_at` (`created_at`),
  CONSTRAINT `fk_sosh_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sosh_seller` FOREIGN KEY (`seller_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
