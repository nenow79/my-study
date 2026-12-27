CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text,
	`session_id` text,
	`path` text,
	`model` text NOT NULL,
	`mode` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`due` integer NOT NULL,
	`error` text,
	`result` text,
	`cost` integer DEFAULT 0 NOT NULL,
	`known` integer DEFAULT 0 NOT NULL,
	`unknown` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`name` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `sessions` ADD `review` text DEFAULT '{}' NOT NULL;