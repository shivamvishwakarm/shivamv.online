CREATE TABLE `ai_usage_daily` (
	`usage_date` text PRIMARY KEY NOT NULL,
	`neurons_used` integer DEFAULT 0 NOT NULL,
	`requests_count` integer DEFAULT 0 NOT NULL,
	`fallback_count` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `article_evaluations` (
	`id` text PRIMARY KEY NOT NULL,
	`article_id` text NOT NULL,
	`content_hash` text NOT NULL,
	`technical_depth` integer NOT NULL,
	`educational_value` integer NOT NULL,
	`practical_applicability` integer NOT NULL,
	`originality` integer NOT NULL,
	`source_credibility` integer NOT NULL,
	`quality_score` real NOT NULL,
	`summary` text NOT NULL,
	`learning_outcomes` text NOT NULL,
	`problem_statement` text NOT NULL,
	`technical_approach` text NOT NULL,
	`architecture_overview` text,
	`trade_offs` text,
	`key_concepts` text NOT NULL,
	`why_it_matters` text,
	`potential_outdatedness` text,
	`evaluation_explanation` text NOT NULL,
	`evaluation_model` text NOT NULL,
	`prompt_version` text NOT NULL,
	`evaluation_type` text NOT NULL,
	`evaluated_at` text NOT NULL,
	FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_eval_article_hash_prompt` ON `article_evaluations` (`article_id`,`content_hash`,`prompt_version`);--> statement-breakpoint
CREATE INDEX `idx_eval_quality_score` ON `article_evaluations` (`quality_score`);--> statement-breakpoint
CREATE TABLE `article_sources` (
	`article_id` text NOT NULL,
	`source_id` text NOT NULL,
	`source_url` text NOT NULL,
	`discovered_at` text NOT NULL,
	PRIMARY KEY(`article_id`, `source_id`),
	FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `article_technologies` (
	`article_id` text NOT NULL,
	`technology_id` text NOT NULL,
	`confidence` real DEFAULT 1 NOT NULL,
	PRIMARY KEY(`article_id`, `technology_id`),
	FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`technology_id`) REFERENCES `technologies`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `article_topics` (
	`article_id` text NOT NULL,
	`topic_id` text NOT NULL,
	`confidence` real DEFAULT 1 NOT NULL,
	PRIMARY KEY(`article_id`, `topic_id`),
	FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `articles` (
	`id` text PRIMARY KEY NOT NULL,
	`primary_source_id` text NOT NULL,
	`title` text NOT NULL,
	`canonical_url` text NOT NULL,
	`normalized_url` text NOT NULL,
	`author` text,
	`publisher` text,
	`description` text,
	`published_at` text,
	`updated_at_source` text,
	`discovered_at` text NOT NULL,
	`extracted_content` text,
	`content_hash` text,
	`word_count` integer DEFAULT 0 NOT NULL,
	`reading_time` integer DEFAULT 0 NOT NULL,
	`content_type` text,
	`difficulty` text,
	`lifespan` text,
	`featured_image_url` text,
	`extraction_status` text DEFAULT 'pending' NOT NULL,
	`is_published` integer DEFAULT false NOT NULL,
	`published_to_feed_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`primary_source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_articles_normalized_url` ON `articles` (`normalized_url`);--> statement-breakpoint
CREATE INDEX `idx_articles_content_hash` ON `articles` (`content_hash`);--> statement-breakpoint
CREATE INDEX `idx_articles_published_at` ON `articles` (`published_at`);--> statement-breakpoint
CREATE INDEX `idx_articles_extraction_status` ON `articles` (`extraction_status`);--> statement-breakpoint
CREATE INDEX `idx_articles_is_published` ON `articles` (`is_published`);--> statement-breakpoint
CREATE TABLE `collection_items` (
	`collection_id` text NOT NULL,
	`article_id` text NOT NULL,
	`added_at` text NOT NULL,
	PRIMARY KEY(`collection_id`, `article_id`),
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `collections` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `discovery_candidates` (
	`id` text PRIMARY KEY NOT NULL,
	`source_id` text NOT NULL,
	`title` text NOT NULL,
	`url` text NOT NULL,
	`canonical_url` text,
	`normalized_url` text NOT NULL,
	`published_at` text,
	`discovered_at` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`failure_reason` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_candidates_source_norm_url` ON `discovery_candidates` (`source_id`,`normalized_url`);--> statement-breakpoint
CREATE INDEX `idx_candidates_status` ON `discovery_candidates` (`status`);--> statement-breakpoint
CREATE INDEX `idx_candidates_norm_url` ON `discovery_candidates` (`normalized_url`);--> statement-breakpoint
CREATE TABLE `interest_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`profile_name` text NOT NULL,
	`current_learning_goals` text NOT NULL,
	`preferred_difficulty` text DEFAULT 'intermediate' NOT NULL,
	`daily_recommendation_count` integer DEFAULT 8 NOT NULL,
	`public_feed_enabled` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pipeline_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`job_type` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`payload` text DEFAULT '{}' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`max_attempts` integer DEFAULT 3 NOT NULL,
	`scheduled_at` text NOT NULL,
	`locked_at` text,
	`lock_expires_at` text,
	`last_error` text,
	`cursor` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_pipeline_jobs_status_sched` ON `pipeline_jobs` (`status`,`scheduled_at`);--> statement-breakpoint
CREATE INDEX `idx_pipeline_jobs_type_status` ON `pipeline_jobs` (`job_type`,`status`);--> statement-breakpoint
CREATE TABLE `reading_states` (
	`article_id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'unread' NOT NULL,
	`bookmarked` integer DEFAULT false NOT NULL,
	`personal_notes` text,
	`user_rating` integer,
	`completed_at` text,
	`last_read_at` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `recommendation_feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`article_id` text NOT NULL,
	`feedback_type` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_rec_feedback_article` ON `recommendation_feedback` (`article_id`);--> statement-breakpoint
CREATE TABLE `recommendation_items` (
	`id` text PRIMARY KEY NOT NULL,
	`recommendation_set_id` text NOT NULL,
	`article_id` text NOT NULL,
	`rank` integer NOT NULL,
	`quality_score` real NOT NULL,
	`relevance_score` real NOT NULL,
	`freshness_score` real DEFAULT 50 NOT NULL,
	`diversity_score` real DEFAULT 50 NOT NULL,
	`final_score` real NOT NULL,
	`recommendation_reason` text NOT NULL,
	FOREIGN KEY (`recommendation_set_id`) REFERENCES `recommendation_sets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_rec_items_set_article` ON `recommendation_items` (`recommendation_set_id`,`article_id`);--> statement-breakpoint
CREATE INDEX `idx_rec_items_set_rank` ON `recommendation_items` (`recommendation_set_id`,`rank`);--> statement-breakpoint
CREATE TABLE `recommendation_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`recommendation_date` text NOT NULL,
	`generated_at` text NOT NULL,
	`generation_version` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_rec_sets_date` ON `recommendation_sets` (`recommendation_date`);--> statement-breakpoint
CREATE TABLE `sources` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`website_url` text NOT NULL,
	`description` text,
	`source_type` text DEFAULT 'engineering_blog' NOT NULL,
	`category` text NOT NULL,
	`feed_url` text,
	`sitemap_url` text,
	`archive_url` text,
	`discovery_method` text DEFAULT 'rss' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`historical_enabled` integer DEFAULT true NOT NULL,
	`request_frequency_hours` integer DEFAULT 6 NOT NULL,
	`credibility_score` integer DEFAULT 4 NOT NULL,
	`last_synced_at` text,
	`last_error` text,
	`total_discovered` integer DEFAULT 0 NOT NULL,
	`total_accepted` integer DEFAULT 0 NOT NULL,
	`backfill_cursor` text,
	`backfill_status` text DEFAULT 'idle' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_sources_active` ON `sources` (`is_active`);--> statement-breakpoint
CREATE INDEX `idx_sources_category` ON `sources` (`category`);--> statement-breakpoint
CREATE TABLE `technologies` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_technologies_slug` ON `technologies` (`slug`);--> statement-breakpoint
CREATE TABLE `technology_preferences` (
	`id` text PRIMARY KEY NOT NULL,
	`technology_id` text NOT NULL,
	`preference_score` real DEFAULT 50 NOT NULL,
	FOREIGN KEY (`technology_id`) REFERENCES `technologies`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_tech_pref_tech_id` ON `technology_preferences` (`technology_id`);--> statement-breakpoint
CREATE TABLE `topic_preferences` (
	`id` text PRIMARY KEY NOT NULL,
	`topic_id` text NOT NULL,
	`preference_score` real DEFAULT 50 NOT NULL,
	FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_topic_pref_topic_id` ON `topic_preferences` (`topic_id`);--> statement-breakpoint
CREATE TABLE `topics` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`parent_id` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_topics_slug` ON `topics` (`slug`);