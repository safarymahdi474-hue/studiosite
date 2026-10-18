ALTER TABLE `ideas` ADD `saves` integer;
--> statement-breakpoint
ALTER TABLE `ideas` ADD `comments` integer;
--> statement-breakpoint
CREATE TABLE `idea_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
