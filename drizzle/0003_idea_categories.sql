ALTER TABLE `ideas` ADD `category` text DEFAULT '' NOT NULL;
--> statement-breakpoint
UPDATE `ideas` SET `hidden` = 1 WHERE `source` = 'pixabay' AND `category` = '';
