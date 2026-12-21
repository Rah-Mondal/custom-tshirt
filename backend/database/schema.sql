-- ===========================================================================
--  CUSTOM T-SHIRT ECOMMERCE  —  FULL DATABASE SCHEMA
--  Target: MySQL 5.7+ / MariaDB 10.4+  (import through phpMyAdmin)
--
--  HOW TO USE
--    1. phpMyAdmin -> Import -> choose this file -> Go
--       (the script creates the database `custom_tshirt` itself)
--    2. Make sure backend/.env DB_NAME matches the database name below.
--    3. In /backend run `npm run seed` to write the sample design artwork
--       into /backend/uploads/designs and sync the admin password.
--
--  Default logins (change them!):
--    admin@teeverse.test    / Admin@12345     (admin panel)
--    customer@teeverse.test / Admin@12345     (storefront)
--
--  Re-importing this file WIPES all data — it drops every table first.
-- ===========================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';

CREATE DATABASE IF NOT EXISTS `custom_tshirt`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `custom_tshirt`;

-- ---------------------------------------------------------------------------
-- Drop in dependency-safe order so the file can be re-imported any time.
-- ---------------------------------------------------------------------------
DROP TABLE IF EXISTS `order_status_history`;
DROP TABLE IF EXISTS `payments`;
DROP TABLE IF EXISTS `order_items`;
DROP TABLE IF EXISTS `notifications`;
DROP TABLE IF EXISTS `product_reviews`;
DROP TABLE IF EXISTS `orders`;
DROP TABLE IF EXISTS `cart_items`;
DROP TABLE IF EXISTS `carts`;
DROP TABLE IF EXISTS `wishlists`;
DROP TABLE IF EXISTS `customizations`;
DROP TABLE IF EXISTS `templates`;
DROP TABLE IF EXISTS `designs`;
DROP TABLE IF EXISTS `design_categories`;
DROP TABLE IF EXISTS `product_variants`;
DROP TABLE IF EXISTS `product_images`;
DROP TABLE IF EXISTS `product_colors`;
DROP TABLE IF EXISTS `products`;
DROP TABLE IF EXISTS `categories`;
DROP TABLE IF EXISTS `coupons`;
DROP TABLE IF EXISTS `refresh_tokens`;
DROP TABLE IF EXISTS `password_resets`;
DROP TABLE IF EXISTS `addresses`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `settings`;
DROP TABLE IF EXISTS `counters`;

-- ===========================================================================
--  1. USERS & AUTH
-- ===========================================================================

CREATE TABLE `users` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`           VARCHAR(120)  NOT NULL,
  `email`          VARCHAR(190)  NOT NULL,
  `phone`          VARCHAR(20)   DEFAULT NULL,
  `password_hash`  VARCHAR(255)  NOT NULL,
  `role`           ENUM('user','staff','admin') NOT NULL DEFAULT 'user',
  `avatar_url`     VARCHAR(500)  DEFAULT NULL,
  `is_active`      TINYINT(1)    NOT NULL DEFAULT 1,
  `email_verified` TINYINT(1)    NOT NULL DEFAULT 0,
  `last_login_at`  DATETIME      DEFAULT NULL,
  `created_at`     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_role` (`role`),
  KEY `idx_users_phone` (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `addresses` (
  `id`              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`         INT UNSIGNED NOT NULL,
  `label`           VARCHAR(40)  NOT NULL DEFAULT 'Home',   -- Home / Work / Other
  `full_name`       VARCHAR(120) NOT NULL,
  `phone`           VARCHAR(20)  NOT NULL,
  `alternate_phone` VARCHAR(20)  DEFAULT NULL,
  `line1`           VARCHAR(255) NOT NULL,
  `line2`           VARCHAR(255) DEFAULT NULL,
  `landmark`        VARCHAR(160) DEFAULT NULL,
  `city`            VARCHAR(100) NOT NULL,
  `state`           VARCHAR(100) NOT NULL,
  `pincode`         VARCHAR(12)  NOT NULL,
  `country`         VARCHAR(80)  NOT NULL DEFAULT 'India',
  `is_default`      TINYINT(1)   NOT NULL DEFAULT 0,
  `created_at`      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_addresses_user` (`user_id`,`is_default`),
  CONSTRAINT `fk_addresses_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `refresh_tokens` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED NOT NULL,
  `token_hash` CHAR(64)     NOT NULL,
  `user_agent` VARCHAR(255) DEFAULT NULL,
  `ip_address` VARCHAR(64)  DEFAULT NULL,
  `expires_at` DATETIME     NOT NULL,
  `revoked_at` DATETIME     DEFAULT NULL,
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_refresh_token` (`token_hash`),
  KEY `idx_refresh_user` (`user_id`),
  CONSTRAINT `fk_refresh_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `password_resets` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED NOT NULL,
  `token_hash` CHAR(64)  NOT NULL,
  `expires_at` DATETIME  NOT NULL,
  `used_at`    DATETIME  DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reset_token` (`token_hash`),
  KEY `idx_reset_user` (`user_id`),
  CONSTRAINT `fk_reset_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===========================================================================
--  2. CATALOG — categories, products, colours, variants, images
-- ===========================================================================

CREATE TABLE `categories` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`        VARCHAR(120) NOT NULL,
  `slug`        VARCHAR(140) NOT NULL,
  `description` TEXT         DEFAULT NULL,
  `image_url`   VARCHAR(500) DEFAULT NULL,
  `parent_id`   INT UNSIGNED DEFAULT NULL,
  `sort_order`  INT          NOT NULL DEFAULT 0,
  `is_active`   TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at`  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_categories_slug` (`slug`),
  KEY `idx_categories_parent` (`parent_id`),
  CONSTRAINT `fk_categories_parent` FOREIGN KEY (`parent_id`) REFERENCES `categories`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `products` (
  `id`               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`             VARCHAR(180) NOT NULL,
  `slug`             VARCHAR(200) NOT NULL,
  `sku`              VARCHAR(60)  DEFAULT NULL,
  `description`      TEXT         DEFAULT NULL,
  `category_id`      INT UNSIGNED DEFAULT NULL,
  `base_price`       DECIMAL(10,2) NOT NULL DEFAULT 0.00,  -- MRP
  `sale_price`       DECIMAL(10,2) DEFAULT NULL,           -- selling price when on offer
  `gender`           ENUM('men','women','unisex','kids') NOT NULL DEFAULT 'unisex',
  `fabric`           VARCHAR(80)  DEFAULT NULL,            -- 100% Cotton, Poly-Cotton ...
  `fit`              VARCHAR(60)  DEFAULT NULL,            -- Regular / Oversized / Slim
  `sleeve`           VARCHAR(60)  DEFAULT NULL,            -- Half / Full
  `neck`             VARCHAR(60)  DEFAULT NULL,            -- Round / Polo / V-neck
  `gsm`              SMALLINT UNSIGNED DEFAULT NULL,
  -- Printable window as a % of the mockup: {"x":30,"y":22,"width":40,"height":48}
  `print_area_front` JSON         DEFAULT NULL,
  `print_area_back`  JSON         DEFAULT NULL,
  `is_customizable`  TINYINT(1)   NOT NULL DEFAULT 1,
  `is_active`        TINYINT(1)   NOT NULL DEFAULT 1,
  `is_featured`      TINYINT(1)   NOT NULL DEFAULT 0,
  `rating`           DECIMAL(3,2) NOT NULL DEFAULT 0.00,
  `review_count`     INT UNSIGNED NOT NULL DEFAULT 0,
  `sold_count`       INT UNSIGNED NOT NULL DEFAULT 0,
  `meta_title`       VARCHAR(200) DEFAULT NULL,
  `meta_description` VARCHAR(400) DEFAULT NULL,
  `created_at`       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_products_slug` (`slug`),
  KEY `idx_products_category` (`category_id`),
  KEY `idx_products_active` (`is_active`,`is_featured`),
  KEY `idx_products_gender` (`gender`),
  CONSTRAINT `fk_products_category` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A colourway of a product. Holds the blank mockup images the customiser draws on.
-- Leave the images NULL and the apps fall back to a built-in SVG tee tinted with color_hex.
CREATE TABLE `product_colors` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id`  INT UNSIGNED NOT NULL,
  `color_name`  VARCHAR(60)  NOT NULL,
  `color_hex`   VARCHAR(9)   NOT NULL DEFAULT '#FFFFFF',
  `front_image` VARCHAR(500) DEFAULT NULL,
  `back_image`  VARCHAR(500) DEFAULT NULL,
  `sort_order`  INT          NOT NULL DEFAULT 0,
  `is_active`   TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_colors_product` (`product_id`),
  CONSTRAINT `fk_colors_product` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Stock keeping unit = product + colour + size.
CREATE TABLE `product_variants` (
  `id`               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id`       INT UNSIGNED NOT NULL,
  `color_id`         INT UNSIGNED DEFAULT NULL,
  `size`             VARCHAR(12)  NOT NULL,          -- XS S M L XL XXL 3XL
  `sku`              VARCHAR(80)  DEFAULT NULL,
  `additional_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `stock`            INT          NOT NULL DEFAULT 0,
  `is_active`        TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_variant` (`product_id`,`color_id`,`size`),
  UNIQUE KEY `uq_variant_sku` (`sku`),
  KEY `idx_variant_color` (`color_id`),
  CONSTRAINT `fk_variants_product` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_variants_color`   FOREIGN KEY (`color_id`)   REFERENCES `product_colors`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `product_images` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` INT UNSIGNED NOT NULL,
  `color_id`   INT UNSIGNED DEFAULT NULL,
  `image_url`  VARCHAR(500) NOT NULL,
  `alt_text`   VARCHAR(200) DEFAULT NULL,
  `is_primary` TINYINT(1)   NOT NULL DEFAULT 0,
  `sort_order` INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_images_product` (`product_id`,`is_primary`),
  KEY `idx_images_color` (`color_id`),
  CONSTRAINT `fk_images_product` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_images_color`   FOREIGN KEY (`color_id`)   REFERENCES `product_colors`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===========================================================================
--  3. DESIGN LIBRARY — the artwork shoppers drop onto a t-shirt
-- ===========================================================================

CREATE TABLE `design_categories` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`       VARCHAR(120) NOT NULL,
  `slug`       VARCHAR(140) NOT NULL,
  `icon`       VARCHAR(80)  DEFAULT NULL,
  `image_url`  VARCHAR(500) DEFAULT NULL,
  `sort_order` INT          NOT NULL DEFAULT 0,
  `is_active`  TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_design_categories_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `designs` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`          VARCHAR(180) NOT NULL,
  `slug`          VARCHAR(200) NOT NULL,
  `category_id`   INT UNSIGNED DEFAULT NULL,
  `image_url`     VARCHAR(500) NOT NULL,
  `thumbnail_url` VARCHAR(500) DEFAULT NULL,
  `tags`          VARCHAR(500) DEFAULT NULL,   -- comma separated, powers the search box
  `price`         DECIMAL(10,2) NOT NULL DEFAULT 0.00,  -- add-on cost when applied
  `is_premium`    TINYINT(1)   NOT NULL DEFAULT 0,
  `is_active`     TINYINT(1)   NOT NULL DEFAULT 1,
  `usage_count`   INT UNSIGNED NOT NULL DEFAULT 0,
  `source`        ENUM('library','user_upload') NOT NULL DEFAULT 'library',
  `uploaded_by`   INT UNSIGNED DEFAULT NULL,
  `created_at`    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_designs_slug` (`slug`),
  KEY `idx_designs_category` (`category_id`,`is_active`),
  KEY `idx_designs_source` (`source`),
  CONSTRAINT `fk_designs_category` FOREIGN KEY (`category_id`) REFERENCES `design_categories`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_designs_user`     FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A ready-made "t-shirt + artwork" combo shown on the storefront home page.
-- Buy it as-is, or hit "Customise" to load `design_data` into the editor.
CREATE TABLE `templates` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`          VARCHAR(180) NOT NULL,
  `slug`          VARCHAR(200) NOT NULL,
  `product_id`    INT UNSIGNED NOT NULL,
  `color_id`      INT UNSIGNED DEFAULT NULL,
  `design_data`   JSON         DEFAULT NULL,   -- { "layers": [...] } — the saved canvas
  `preview_front` VARCHAR(500) DEFAULT NULL,
  `preview_back`  VARCHAR(500) DEFAULT NULL,
  `extra_price`   DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `tags`          VARCHAR(500) DEFAULT NULL,
  `is_featured`   TINYINT(1)   NOT NULL DEFAULT 0,
  `is_active`     TINYINT(1)   NOT NULL DEFAULT 1,
  `sort_order`    INT          NOT NULL DEFAULT 0,
  `created_at`    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_templates_slug` (`slug`),
  KEY `idx_templates_product` (`product_id`),
  KEY `idx_templates_active` (`is_active`,`is_featured`),
  CONSTRAINT `fk_templates_product` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_templates_color`   FOREIGN KEY (`color_id`)   REFERENCES `product_colors`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A saved canvas belonging to one cart line / order line.
CREATE TABLE `customizations` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `uuid`          CHAR(36)     NOT NULL,
  `user_id`       INT UNSIGNED DEFAULT NULL,  -- NULL while the shopper is still a guest
  `product_id`    INT UNSIGNED NOT NULL,
  `color_id`      INT UNSIGNED DEFAULT NULL,
  `template_id`   INT UNSIGNED DEFAULT NULL,
  `name`          VARCHAR(180) DEFAULT NULL,
  `design_data`   JSON         NOT NULL,      -- { "layers": [ {type,side,x,y,width,height,rotation,...} ] }
  `preview_front` VARCHAR(500) DEFAULT NULL,
  `preview_back`  VARCHAR(500) DEFAULT NULL,
  `extra_price`   DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `created_at`    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_customizations_uuid` (`uuid`),
  KEY `idx_customizations_user` (`user_id`),
  KEY `idx_customizations_product` (`product_id`),
  CONSTRAINT `fk_custom_user`     FOREIGN KEY (`user_id`)     REFERENCES `users`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_custom_product`  FOREIGN KEY (`product_id`)  REFERENCES `products`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_custom_color`    FOREIGN KEY (`color_id`)    REFERENCES `product_colors`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_custom_template` FOREIGN KEY (`template_id`) REFERENCES `templates`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===========================================================================
--  4. CART & WISHLIST
-- ===========================================================================

CREATE TABLE `carts` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED DEFAULT NULL,
  `session_id` CHAR(36)     DEFAULT NULL,   -- guest cart key sent by the storefront
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cart_user` (`user_id`),
  UNIQUE KEY `uq_cart_session` (`session_id`),
  CONSTRAINT `fk_carts_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `cart_items` (
  `id`               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `cart_id`          INT UNSIGNED NOT NULL,
  `product_id`       INT UNSIGNED NOT NULL,
  `variant_id`       INT UNSIGNED DEFAULT NULL,
  `color_id`         INT UNSIGNED DEFAULT NULL,
  `customization_id` INT UNSIGNED DEFAULT NULL,
  `template_id`      INT UNSIGNED DEFAULT NULL,
  `size`             VARCHAR(12)  NOT NULL,
  `quantity`         INT UNSIGNED NOT NULL DEFAULT 1,
  `unit_price`       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `created_at`       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cart_items_cart` (`cart_id`),
  KEY `idx_cart_items_product` (`product_id`),
  KEY `idx_cart_items_custom` (`customization_id`),
  CONSTRAINT `fk_cart_items_cart`     FOREIGN KEY (`cart_id`)          REFERENCES `carts`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cart_items_product`  FOREIGN KEY (`product_id`)       REFERENCES `products`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cart_items_variant`  FOREIGN KEY (`variant_id`)       REFERENCES `product_variants`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_cart_items_color`    FOREIGN KEY (`color_id`)         REFERENCES `product_colors`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_cart_items_custom`   FOREIGN KEY (`customization_id`) REFERENCES `customizations`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_cart_items_template` FOREIGN KEY (`template_id`)      REFERENCES `templates`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `wishlists` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`     INT UNSIGNED NOT NULL,
  `product_id`  INT UNSIGNED DEFAULT NULL,
  `template_id` INT UNSIGNED DEFAULT NULL,
  `created_at`  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_wishlist` (`user_id`,`product_id`,`template_id`),
  CONSTRAINT `fk_wishlist_user`     FOREIGN KEY (`user_id`)     REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wishlist_product`  FOREIGN KEY (`product_id`)  REFERENCES `products`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wishlist_template` FOREIGN KEY (`template_id`) REFERENCES `templates`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===========================================================================
--  5. COUPONS
-- ===========================================================================

CREATE TABLE `coupons` (
  `id`              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code`            VARCHAR(40)  NOT NULL,
  `description`     VARCHAR(255) DEFAULT NULL,
  `discount_type`   ENUM('percent','fixed') NOT NULL DEFAULT 'percent',
  `discount_value`  DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `min_order_value` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `max_discount`    DECIMAL(10,2) DEFAULT NULL,
  `usage_limit`     INT UNSIGNED DEFAULT NULL,  -- NULL = unlimited
  `used_count`      INT UNSIGNED NOT NULL DEFAULT 0,
  `per_user_limit`  INT UNSIGNED NOT NULL DEFAULT 1,
  `starts_at`       DATETIME     DEFAULT NULL,
  `expires_at`      DATETIME     DEFAULT NULL,
  `is_active`       TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at`      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_coupons_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===========================================================================
--  6. ORDERS
-- ===========================================================================

CREATE TABLE `orders` (
  `id`                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_number`         VARCHAR(40)  NOT NULL,
  `user_id`              INT UNSIGNED DEFAULT NULL,
  `status`               ENUM('pending','confirmed','processing','printing','packed','shipped','out_for_delivery','delivered','cancelled','returned','refunded')
                         NOT NULL DEFAULT 'pending',
  `payment_status`       ENUM('pending','paid','failed','refunded','partially_refunded') NOT NULL DEFAULT 'pending',
  `payment_method`       ENUM('razorpay','cod') NOT NULL DEFAULT 'razorpay',

  -- money (all figures stored in major units, 2 dp)
  `subtotal`             DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `discount_total`       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `shipping_fee`         DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `tax_total`            DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `grand_total`          DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `currency`             CHAR(3)       NOT NULL DEFAULT 'INR',
  `coupon_code`          VARCHAR(40)   DEFAULT NULL,

  -- customer snapshot (kept even if the account is later deleted)
  `customer_name`        VARCHAR(120) NOT NULL,
  `customer_email`       VARCHAR(190) NOT NULL,
  `customer_phone`       VARCHAR(20)  NOT NULL,

  -- shipping address snapshot
  `ship_full_name`       VARCHAR(120) NOT NULL,
  `ship_phone`           VARCHAR(20)  NOT NULL,
  `ship_line1`           VARCHAR(255) NOT NULL,
  `ship_line2`           VARCHAR(255) DEFAULT NULL,
  `ship_landmark`        VARCHAR(160) DEFAULT NULL,
  `ship_city`            VARCHAR(100) NOT NULL,
  `ship_state`           VARCHAR(100) NOT NULL,
  `ship_pincode`         VARCHAR(12)  NOT NULL,
  `ship_country`         VARCHAR(80)  NOT NULL DEFAULT 'India',

  `customer_note`        VARCHAR(500) DEFAULT NULL,
  `admin_note`           VARCHAR(500) DEFAULT NULL,

  -- invoice / shipping label
  `invoice_number`       VARCHAR(40)  DEFAULT NULL,
  `invoice_path`         VARCHAR(500) DEFAULT NULL,
  `invoice_generated_at` DATETIME     DEFAULT NULL,

  -- delivery tracking
  `courier_name`         VARCHAR(120) DEFAULT NULL,
  `tracking_number`      VARCHAR(120) DEFAULT NULL,
  `tracking_url`         VARCHAR(500) DEFAULT NULL,
  `estimated_delivery`   DATE         DEFAULT NULL,

  `placed_at`            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `confirmed_at`         DATETIME     DEFAULT NULL,
  `shipped_at`           DATETIME     DEFAULT NULL,
  `delivered_at`         DATETIME     DEFAULT NULL,
  `cancelled_at`         DATETIME     DEFAULT NULL,
  `cancel_reason`        VARCHAR(300) DEFAULT NULL,
  `created_at`           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_orders_number` (`order_number`),
  UNIQUE KEY `uq_orders_invoice` (`invoice_number`),
  KEY `idx_orders_user` (`user_id`),
  KEY `idx_orders_status` (`status`,`payment_status`),
  KEY `idx_orders_placed` (`placed_at`),
  KEY `idx_orders_tracking` (`tracking_number`),
  CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `order_items` (
  `id`               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id`         INT UNSIGNED NOT NULL,
  `product_id`       INT UNSIGNED DEFAULT NULL,
  `variant_id`       INT UNSIGNED DEFAULT NULL,
  `customization_id` INT UNSIGNED DEFAULT NULL,
  `template_id`      INT UNSIGNED DEFAULT NULL,

  -- snapshot, so a printed invoice never changes when the catalog does
  `product_name`     VARCHAR(200) NOT NULL,
  `product_sku`      VARCHAR(80)  DEFAULT NULL,
  `color_name`       VARCHAR(60)  DEFAULT NULL,
  `color_hex`        VARCHAR(9)   DEFAULT NULL,
  `size`             VARCHAR(12)  NOT NULL,
  `quantity`         INT UNSIGNED NOT NULL DEFAULT 1,
  `unit_price`       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `line_total`       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `is_customized`    TINYINT(1)   NOT NULL DEFAULT 0,
  `design_data`      JSON         DEFAULT NULL,   -- exact print instructions
  `preview_front`    VARCHAR(500) DEFAULT NULL,
  `preview_back`     VARCHAR(500) DEFAULT NULL,
  `print_notes`      VARCHAR(300) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_order_items_order` (`order_id`),
  KEY `idx_order_items_product` (`product_id`),
  CONSTRAINT `fk_order_items_order`   FOREIGN KEY (`order_id`)         REFERENCES `orders`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_order_items_product` FOREIGN KEY (`product_id`)       REFERENCES `products`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_order_items_variant` FOREIGN KEY (`variant_id`)       REFERENCES `product_variants`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_order_items_custom`  FOREIGN KEY (`customization_id`) REFERENCES `customizations`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_order_items_tpl`     FOREIGN KEY (`template_id`)      REFERENCES `templates`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `payments` (
  `id`                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id`            INT UNSIGNED NOT NULL,
  `gateway`             VARCHAR(40)  NOT NULL DEFAULT 'razorpay',
  `razorpay_order_id`   VARCHAR(80)  DEFAULT NULL,
  `razorpay_payment_id` VARCHAR(80)  DEFAULT NULL,
  `razorpay_signature`  VARCHAR(255) DEFAULT NULL,
  `amount`              DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `currency`            CHAR(3)      NOT NULL DEFAULT 'INR',
  `status`              ENUM('created','authorized','captured','failed','refunded') NOT NULL DEFAULT 'created',
  `method`              VARCHAR(40)  DEFAULT NULL,  -- card / upi / netbanking ...
  `error_code`          VARCHAR(80)  DEFAULT NULL,
  `error_description`   VARCHAR(400) DEFAULT NULL,
  `refund_id`           VARCHAR(80)  DEFAULT NULL,
  `refund_amount`       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `raw_response`        JSON         DEFAULT NULL,
  `created_at`          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_payments_order` (`order_id`),
  KEY `idx_payments_rzp_order` (`razorpay_order_id`),
  UNIQUE KEY `uq_payments_rzp_payment` (`razorpay_payment_id`),
  CONSTRAINT `fk_payments_order` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every status change is appended here; the storefront tracking page reads it.
CREATE TABLE `order_status_history` (
  `id`                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id`            INT UNSIGNED NOT NULL,
  `status`              ENUM('pending','confirmed','processing','printing','packed','shipped','out_for_delivery','delivered','cancelled','returned','refunded') NOT NULL,
  `title`               VARCHAR(120) NOT NULL,
  `message`             VARCHAR(400) DEFAULT NULL,
  `location`            VARCHAR(160) DEFAULT NULL,
  `is_customer_visible` TINYINT(1)   NOT NULL DEFAULT 1,
  `changed_by`          INT UNSIGNED DEFAULT NULL,
  `created_at`          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_history_order` (`order_id`,`created_at`),
  CONSTRAINT `fk_history_order` FOREIGN KEY (`order_id`)   REFERENCES `orders`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_history_user`  FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===========================================================================
--  7. REVIEWS, NOTIFICATIONS, SETTINGS, COUNTERS
-- ===========================================================================

CREATE TABLE `product_reviews` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id`  INT UNSIGNED NOT NULL,
  `user_id`     INT UNSIGNED NOT NULL,
  `order_id`    INT UNSIGNED DEFAULT NULL,
  `rating`      TINYINT UNSIGNED NOT NULL,
  `title`       VARCHAR(160) DEFAULT NULL,
  `comment`     TEXT         DEFAULT NULL,
  `is_approved` TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at`  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_review_user_product` (`product_id`,`user_id`),
  KEY `idx_reviews_product` (`product_id`,`is_approved`),
  CONSTRAINT `fk_reviews_product` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_reviews_user`    FOREIGN KEY (`user_id`)    REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_reviews_order`   FOREIGN KEY (`order_id`)   REFERENCES `orders`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Admin bell notifications (new order, payment failed, …) and customer alerts.
CREATE TABLE `notifications` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `audience`   ENUM('admin','user') NOT NULL DEFAULT 'admin',
  `user_id`    INT UNSIGNED DEFAULT NULL,  -- set when audience = 'user'
  `type`       VARCHAR(60)  NOT NULL,      -- order.created / order.shipped / ...
  `title`      VARCHAR(160) NOT NULL,
  `message`    VARCHAR(500) DEFAULT NULL,
  `order_id`   INT UNSIGNED DEFAULT NULL,
  `link`       VARCHAR(300) DEFAULT NULL,
  `is_read`    TINYINT(1)   NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notifications_audience` (`audience`,`is_read`,`created_at`),
  KEY `idx_notifications_user` (`user_id`),
  CONSTRAINT `fk_notifications_order` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_notifications_user`  FOREIGN KEY (`user_id`)  REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `settings` (
  `key_name`   VARCHAR(80)  NOT NULL,
  `value`      TEXT         DEFAULT NULL,
  `updated_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`key_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Gives gap-free sequential invoice numbers, one counter per calendar year.
CREATE TABLE `counters` (
  `name`       VARCHAR(60)  NOT NULL,
  `value`      INT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ===========================================================================
--  8. SEED DATA
-- ===========================================================================

-- Both passwords below are  Admin@12345  (bcrypt, 10 rounds)
INSERT INTO `users` (`name`,`email`,`phone`,`password_hash`,`role`,`is_active`,`email_verified`) VALUES
('Store Admin','admin@teeverse.test','+919000000000','$2a$10$ipxWLmHJMYQRiqUhW7/0du37H5iWY8FfuUYk/NNl1H9siTNLPAP2m','admin',1,1),
('Demo Customer','customer@teeverse.test','+919111111111','$2a$10$ipxWLmHJMYQRiqUhW7/0du37H5iWY8FfuUYk/NNl1H9siTNLPAP2m','user',1,1);

INSERT INTO `addresses`
  (`user_id`,`label`,`full_name`,`phone`,`line1`,`line2`,`landmark`,`city`,`state`,`pincode`,`country`,`is_default`) VALUES
(2,'Home','Demo Customer','+919111111111','22 Lake Gardens','Flat 4B','Near City Mall','Kolkata','West Bengal','700045','India',1);

INSERT INTO `categories` (`name`,`slug`,`description`,`sort_order`,`is_active`) VALUES
('Men','men','T-shirts cut for men',1,1),
('Women','women','T-shirts cut for women',2,1),
('Unisex','unisex','Fits everyone',3,1),
('Kids','kids','Small sizes, big personality',4,1),
('Oversized','oversized','Relaxed drop-shoulder fits',5,1);

INSERT INTO `design_categories` (`name`,`slug`,`icon`,`sort_order`,`is_active`) VALUES
('Nature','nature','leaf',1,1),
('Abstract','abstract','shapes',2,1),
('Typography','typography','type',3,1),
('Animals','animals','paw',4,1),
('Space','space','rocket',5,1),
('Anime','anime','sparkles',6,1),
('Sports','sports','trophy',7,1),
('Festive','festive','gift',8,1);

INSERT INTO `products`
  (`name`,`slug`,`sku`,`description`,`category_id`,`base_price`,`sale_price`,`gender`,`fabric`,`fit`,`sleeve`,`neck`,`gsm`,`print_area_front`,`print_area_back`,`is_customizable`,`is_active`,`is_featured`) VALUES
('Classic Round Neck Tee','classic-round-neck-tee','TSH-CLS-001','Pre-shrunk 100% combed cotton with a soft hand feel. The everyday blank that takes print beautifully.',3,799.00,549.00,'unisex','100% Cotton','Regular','Half','Round',180,'{"x":30,"y":22,"width":40,"height":48}','{"x":30,"y":20,"width":40,"height":50}',1,1,1),
('Oversized Drop Shoulder Tee','oversized-drop-shoulder-tee','TSH-OVS-002','Heavy 240 GSM oversized tee with drop shoulders and a boxy fit. Maximum print real estate.',5,1099.00,799.00,'unisex','Cotton Terry','Oversized','Half','Round',240,'{"x":26,"y":20,"width":48,"height":55}','{"x":26,"y":18,"width":48,"height":58}',1,1,1),
('Women Crop Tee','women-crop-tee','TSH-WCR-003','Cropped length, slim fit, bio-washed cotton. Designed to sit at the waist.',2,899.00,649.00,'women','Bio-washed Cotton','Slim','Half','Round',160,'{"x":32,"y":24,"width":36,"height":38}','{"x":32,"y":22,"width":36,"height":40}',1,1,1),
('Full Sleeve Cotton Tee','full-sleeve-cotton-tee','TSH-FSL-004','Full sleeve tee in mid-weight cotton. Great for layering and for larger chest prints.',1,999.00,749.00,'men','100% Cotton','Regular','Full','Round',190,'{"x":30,"y":22,"width":40,"height":48}','{"x":30,"y":20,"width":40,"height":50}',1,1,0),
('Kids Fun Tee','kids-fun-tee','TSH-KID-005','Soft, skin-friendly cotton tee for ages 2-12. Azo-free inks only.',4,599.00,399.00,'kids','Soft Cotton','Regular','Half','Round',150,'{"x":30,"y":24,"width":40,"height":42}','{"x":30,"y":22,"width":40,"height":44}',1,1,0),
('Polo Neck Tee','polo-neck-tee','TSH-POL-006','Classic pique polo with a two-button placket. Ideal for small chest logos.',1,1199.00,899.00,'men','Cotton Pique','Regular','Half','Polo',220,'{"x":34,"y":26,"width":32,"height":34}','{"x":30,"y":22,"width":40,"height":46}',1,1,0);

INSERT INTO `product_colors` (`product_id`,`color_name`,`color_hex`,`sort_order`,`is_active`) VALUES
(1,'White','#FFFFFF',1,1),(1,'Black','#111111',2,1),(1,'Navy','#1F2A44',3,1),(1,'Bottle Green','#0F5132',4,1),
(2,'White','#FFFFFF',1,1),(2,'Black','#111111',2,1),(2,'Lavender','#C9B6E4',3,1),(2,'Beige','#E8DCC8',4,1),
(3,'White','#FFFFFF',1,1),(3,'Black','#111111',2,1),(3,'Blush Pink','#F3C6C6',3,1),
(4,'White','#FFFFFF',1,1),(4,'Charcoal','#36393E',2,1),
(5,'White','#FFFFFF',1,1),(5,'Sky Blue','#A8D8EA',2,1),(5,'Yellow','#FFD93D',3,1),
(6,'White','#FFFFFF',1,1),(6,'Maroon','#6D1A2E',2,1),(6,'Navy','#1F2A44',3,1);

-- Six sizes for every colour of every product, 50 in stock each.
INSERT INTO `product_variants` (`product_id`,`color_id`,`size`,`sku`,`additional_price`,`stock`,`is_active`)
SELECT c.`product_id`, c.`id`, s.`size`,
       CONCAT(p.`sku`,'-',UPPER(LEFT(REPLACE(c.`color_name`,' ',''),3)),'-',s.`size`),
       s.`extra`, 50, 1
FROM `product_colors` c
JOIN `products` p ON p.`id` = c.`product_id`
JOIN (
  SELECT 'XS' AS `size`, 0.00 AS `extra` UNION ALL
  SELECT 'S',  0.00 UNION ALL
  SELECT 'M',  0.00 UNION ALL
  SELECT 'L',  0.00 UNION ALL
  SELECT 'XL', 50.00 UNION ALL
  SELECT 'XXL',100.00
) s;

-- The artwork files are written by `npm run seed` in /backend.
INSERT INTO `designs` (`name`,`slug`,`category_id`,`image_url`,`thumbnail_url`,`tags`,`price`,`is_premium`,`is_active`,`source`) VALUES
('Hibiscus Bloom','hibiscus-bloom',1,'uploads/designs/sample-flower.svg',NULL,'flower,floral,hibiscus,nature,red,bloom,petal',0.00,0,1,'library'),
('Monstera Leaf','monstera-leaf',1,'uploads/designs/sample-leaf.svg',NULL,'leaf,plant,monstera,green,tropical,nature',0.00,0,1,'library'),
('Mountain Sunrise','mountain-sunrise',1,'uploads/designs/sample-mountain.svg',NULL,'mountain,sunrise,landscape,hill,nature,travel',0.00,0,1,'library'),
('Clear Sky','clear-sky',1,'uploads/designs/sample-sky.svg',NULL,'sky,cloud,blue,weather,sunny,day',0.00,0,1,'library'),
('Cosy Home','cosy-home',2,'uploads/designs/sample-home.svg',NULL,'home,house,cottage,building,roof,cosy',0.00,0,1,'library'),
('Crescent Moon','crescent-moon',5,'uploads/designs/sample-moon.svg',NULL,'moon,night,crescent,space,star,sky',0.00,0,1,'library'),
('Rocket Launch','rocket-launch',5,'uploads/designs/sample-rocket.svg',NULL,'rocket,space,launch,astronaut,nasa,galaxy',49.00,1,1,'library'),
('Wave Lines','wave-lines',2,'uploads/designs/sample-waves.svg',NULL,'wave,abstract,lines,ocean,water,pattern',0.00,0,1,'library'),
('Geometric Prism','geometric-prism',2,'uploads/designs/sample-prism.svg',NULL,'geometry,prism,triangle,abstract,shape,minimal',0.00,0,1,'library'),
('Sleepy Cat','sleepy-cat',4,'uploads/designs/sample-cat.svg',NULL,'cat,animal,kitten,pet,cute,sleep',0.00,0,1,'library'),
('Paw Print','paw-print',4,'uploads/designs/sample-paw.svg',NULL,'paw,dog,animal,pet,print,footprint',0.00,0,1,'library'),
('Stay Wild','stay-wild',3,'uploads/designs/sample-staywild.svg',NULL,'typography,text,quote,wild,slogan,script',0.00,0,1,'library'),
('Good Vibes Only','good-vibes-only',3,'uploads/designs/sample-goodvibes.svg',NULL,'typography,quote,vibes,positive,slogan,text',0.00,0,1,'library'),
('Basketball Dunk','basketball-dunk',7,'uploads/designs/sample-basketball.svg',NULL,'sports,basketball,dunk,ball,game,athlete',49.00,1,1,'library'),
('Festive Lantern','festive-lantern',8,'uploads/designs/sample-lantern.svg',NULL,'festival,lantern,diwali,light,celebration,festive',0.00,0,1,'library');

-- Ready-made t-shirt + artwork combos for the storefront home page.
INSERT INTO `templates` (`name`,`slug`,`product_id`,`color_id`,`design_data`,`extra_price`,`tags`,`is_featured`,`is_active`,`sort_order`) VALUES
('Hibiscus Classic Tee','hibiscus-classic-tee',1,1,
 '{"layers":[{"id":"l1","type":"image","side":"front","designId":1,"src":"uploads/designs/sample-flower.svg","x":50,"y":45,"width":46,"height":46,"rotation":0,"opacity":1,"zIndex":1}]}',
 0.00,'flower,floral,classic,white',1,1,1),
('Monstera Oversized','monstera-oversized',2,5,
 '{"layers":[{"id":"l1","type":"image","side":"front","designId":2,"src":"uploads/designs/sample-leaf.svg","x":50,"y":42,"width":52,"height":52,"rotation":0,"opacity":1,"zIndex":1}]}',
 0.00,'leaf,oversized,tropical',1,1,2),
('Stay Wild Black','stay-wild-black',1,2,
 '{"layers":[{"id":"l1","type":"image","side":"front","designId":12,"src":"uploads/designs/sample-staywild.svg","x":50,"y":40,"width":62,"height":32,"rotation":0,"opacity":1,"zIndex":1}]}',
 0.00,'typography,black,slogan',1,1,3),
('Rocket Kids Tee','rocket-kids-tee',5,13,
 '{"layers":[{"id":"l1","type":"image","side":"front","designId":7,"src":"uploads/designs/sample-rocket.svg","x":50,"y":44,"width":44,"height":48,"rotation":0,"opacity":1,"zIndex":1}]}',
 49.00,'space,kids,rocket',1,1,4),
('Crescent Night Crop','crescent-night-crop',3,10,
 '{"layers":[{"id":"l1","type":"image","side":"front","designId":6,"src":"uploads/designs/sample-moon.svg","x":50,"y":45,"width":40,"height":40,"rotation":0,"opacity":1,"zIndex":1}]}',
 0.00,'moon,crop,night',1,1,5),
('Cosy Home Lavender','cosy-home-lavender',2,7,
 '{"layers":[{"id":"l1","type":"image","side":"front","designId":5,"src":"uploads/designs/sample-home.svg","x":50,"y":44,"width":46,"height":46,"rotation":0,"opacity":1,"zIndex":1}]}',
 0.00,'home,lavender,cosy',0,1,6),
('Wave Lines Navy','wave-lines-navy',1,3,
 '{"layers":[{"id":"l1","type":"image","side":"front","designId":8,"src":"uploads/designs/sample-waves.svg","x":50,"y":46,"width":56,"height":34,"rotation":0,"opacity":1,"zIndex":1}]}',
 0.00,'abstract,navy,waves',0,1,7),
('Sleepy Cat Beige','sleepy-cat-beige',2,8,
 '{"layers":[{"id":"l1","type":"image","side":"front","designId":10,"src":"uploads/designs/sample-cat.svg","x":50,"y":44,"width":46,"height":46,"rotation":0,"opacity":1,"zIndex":1}]}',
 0.00,'cat,animal,beige',0,1,8),
('Basketball Navy Tee','basketball-navy-tee',1,3,
 '{"layers":[{"id":"l1","type":"image","side":"front","designId":14,"src":"uploads/designs/sample-basketball.svg","x":50,"y":44,"width":44,"height":44,"rotation":0,"opacity":1,"zIndex":1}]}',
 49.00,'sports,basketball,navy',0,1,9),
('Good Vibes Crop','good-vibes-crop',3,11,
 '{"layers":[{"id":"l1","type":"image","side":"front","designId":13,"src":"uploads/designs/sample-goodvibes.svg","x":50,"y":44,"width":58,"height":30,"rotation":0,"opacity":1,"zIndex":1}]}',
 0.00,'typography,pink,crop',0,1,10);

INSERT INTO `coupons` (`code`,`description`,`discount_type`,`discount_value`,`min_order_value`,`max_discount`,`usage_limit`,`per_user_limit`,`is_active`) VALUES
('WELCOME10','10% off your first order','percent',10.00,499.00,200.00,NULL,1,1),
('FLAT100','Flat Rs.100 off above Rs.999','fixed',100.00,999.00,NULL,NULL,5,1),
('TEE20','20% off above Rs.1499','percent',20.00,1499.00,500.00,500,2,1);

INSERT INTO `settings` (`key_name`,`value`) VALUES
('store_name','Teeverse'),
('store_tagline','Wear what you imagine'),
('support_email','support@teeverse.test'),
('support_phone','+91 90000 00000'),
('shipping_flat_rate','49'),
('free_shipping_above','999'),
('tax_percent','5'),
('cod_enabled','true'),
('return_window_days','7');

INSERT INTO `counters` (`name`,`value`) VALUES ('invoice', 0);

-- ===========================================================================
--  Done — you should now see 24 tables under the `custom_tshirt` database.
-- ===========================================================================
