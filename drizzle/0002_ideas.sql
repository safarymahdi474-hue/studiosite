CREATE TABLE `ideas` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`source_id` text NOT NULL,
	`post_url` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`views` integer,
	`likes` integer,
	`downloads` integer,
	`mime` text DEFAULT 'image/jpeg' NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`hidden` integer DEFAULT 0 NOT NULL,
	`used_by` text REFERENCES users(id),
	`used_at` integer,
	`added_by` text REFERENCES users(id),
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ideas_source_unique` ON `ideas` (`source`,`source_id`);
--> statement-breakpoint
CREATE INDEX `ideas_created` ON `ideas` (`created_at`);
