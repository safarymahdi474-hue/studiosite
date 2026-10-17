ALTER TABLE `users` ADD `hearts` integer DEFAULT 10 NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD `whips` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD `whip_token` text;
--> statement-breakpoint
ALTER TABLE `projects` ADD `category` text DEFAULT '' NOT NULL;
