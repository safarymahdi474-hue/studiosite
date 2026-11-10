CREATE TABLE `app_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `artist_invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`artist_id` text NOT NULL REFERENCES users(id),
	`status` text DEFAULT 'open' NOT NULL,
	`created` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`closed` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_open_artist_invoice` ON `artist_invoices` (`artist_id`) WHERE `status` = 'open';
--> statement-breakpoint
CREATE TABLE `artist_invoice_items` (
	`id` text PRIMARY KEY NOT NULL,
	`invoice_id` text NOT NULL REFERENCES artist_invoices(id),
	`project_id` text REFERENCES projects(id),
	`title` text NOT NULL,
	`amount` integer NOT NULL,
	`created` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
