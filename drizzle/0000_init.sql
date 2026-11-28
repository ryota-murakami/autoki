CREATE TABLE `analytics_events` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`metadata` text,
	`visitor_id` text,
	`path` text,
	`referrer_host` text,
	`ua_class` text,
	`internal` integer,
	`utm_source` text,
	`utm_medium` text,
	`utm_campaign` text,
	`ref` text,
	`language` text,
	`country` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `analytics_events_type_idx` ON `analytics_events` (`type`);--> statement-breakpoint
CREATE INDEX `analytics_events_created_at_idx` ON `analytics_events` (`created_at`);--> statement-breakpoint
CREATE INDEX `analytics_events_visitor_id_idx` ON `analytics_events` (`visitor_id`);--> statement-breakpoint
CREATE INDEX `analytics_events_path_idx` ON `analytics_events` (`path`);--> statement-breakpoint
CREATE TABLE `availabilities` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`display_name` text NOT NULL,
	`slots` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `availabilities_event_id_idx` ON `availabilities` (`event_id`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`organizer_timezone` text NOT NULL,
	`date_mode` text NOT NULL,
	`range_start` text,
	`range_end` text,
	`specific_days` text,
	`time_start` integer NOT NULL,
	`time_end` integer NOT NULL,
	`slot_duration_minutes` integer,
	`time_start_minutes` integer,
	`time_end_minutes` integer,
	`specific_datetimes` text,
	`organizer_key` text NOT NULL,
	`confirmed_slot` text,
	`added_slots` text,
	`removed_slots` text,
	`allow_maybe` integer,
	`idempotency_key` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `events_idempotency_key_idx` ON `events` (`idempotency_key`);