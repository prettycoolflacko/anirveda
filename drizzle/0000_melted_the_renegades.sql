CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`scope` text NOT NULL,
	`monthly_budget` integer DEFAULT 0 NOT NULL,
	`icon` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_scope_unique` ON `categories` (`name`,`scope`);--> statement-breakpoint
CREATE TABLE `properties` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`address` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `properties_slug_unique` ON `properties` (`slug`);--> statement-breakpoint
CREATE TABLE `recurring_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category_id` integer NOT NULL,
	`property_id` integer,
	`title` text NOT NULL,
	`amount` integer NOT NULL,
	`frequency` text NOT NULL,
	`interval_days` integer,
	`day_of_month` integer,
	`next_due_date` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`property_id`) REFERENCES `properties`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recurring_rules_title_unique` ON `recurring_rules` (`title`);--> statement-breakpoint
CREATE TABLE `rent_payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`room_id` integer NOT NULL,
	`transaction_id` integer NOT NULL,
	`payment_kind` text NOT NULL,
	`months_covered` integer DEFAULT 1 NOT NULL,
	`period_start` text NOT NULL,
	`period_end` text NOT NULL,
	`normalized_monthly` integer NOT NULL,
	FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rent_payments_transaction_id_unique` ON `rent_payments` (`transaction_id`);--> statement-breakpoint
CREATE INDEX `rent_payments_room_id_idx` ON `rent_payments` (`room_id`);--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`property_id` integer NOT NULL,
	`room_code` text NOT NULL,
	`monthly_rate` integer NOT NULL,
	`bundle_3m_rate` integer,
	`tenant_name` text,
	`tenant_phone` text,
	`billing_day` integer,
	`paid_until` text,
	`status` text DEFAULT 'occupied' NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `properties`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rooms_property_code_unique` ON `rooms` (`property_id`,`room_code`);--> statement-breakpoint
CREATE INDEX `rooms_paid_until_idx` ON `rooms` (`paid_until`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category_id` integer NOT NULL,
	`property_id` integer,
	`type` text NOT NULL,
	`scope` text NOT NULL,
	`amount` integer NOT NULL,
	`note` text,
	`occurred_at` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`property_id`) REFERENCES `properties`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `transactions_occurred_at_idx` ON `transactions` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `transactions_property_id_idx` ON `transactions` (`property_id`);--> statement-breakpoint
CREATE INDEX `transactions_category_id_idx` ON `transactions` (`category_id`);