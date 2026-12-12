import {
  sqliteTable,
  text,
  integer,
  real,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";

export const sources = sqliteTable(
  "sources",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    websiteUrl: text("website_url").notNull(),
    description: text("description"),
    sourceType: text("source_type").notNull().default("engineering_blog"),
    category: text("category").notNull(),
    feedUrl: text("feed_url"),
    sitemapUrl: text("sitemap_url"),
    archiveUrl: text("archive_url"),
    discoveryMethod: text("discovery_method").notNull().default("rss"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    historicalEnabled: integer("historical_enabled", { mode: "boolean" })
      .notNull()
      .default(true),
    requestFrequencyHours: integer("request_frequency_hours")
      .notNull()
      .default(6),
    credibilityScore: integer("credibility_score").notNull().default(4),
    lastSyncedAt: text("last_synced_at"),
    lastError: text("last_error"),
    totalDiscovered: integer("total_discovered").notNull().default(0),
    totalAccepted: integer("total_accepted").notNull().default(0),
    backfillCursor: text("backfill_cursor"),
    backfillStatus: text("backfill_status").notNull().default("idle"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_sources_active").on(table.isActive),
    index("idx_sources_category").on(table.category),
  ]
);

export const discoveryCandidates = sqliteTable(
  "discovery_candidates",
  {
    id: text("id").primaryKey(),
    sourceId: text("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    url: text("url").notNull(),
    canonicalUrl: text("canonical_url"),
    normalizedUrl: text("normalized_url").notNull(),
    publishedAt: text("published_at"),
    discoveredAt: text("discovered_at").notNull(),
    description: text("description"),
    status: text("status").notNull().default("pending"),
    failureReason: text("failure_reason"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("uq_candidates_source_norm_url").on(
      table.sourceId,
      table.normalizedUrl
    ),
    index("idx_candidates_status").on(table.status),
    index("idx_candidates_norm_url").on(table.normalizedUrl),
  ]
);

export const articles = sqliteTable(
  "articles",
  {
    id: text("id").primaryKey(),
    primarySourceId: text("primary_source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    canonicalUrl: text("canonical_url").notNull(),
    normalizedUrl: text("normalized_url").notNull(),
    author: text("author"),
    publisher: text("publisher"),
    description: text("description"),
    publishedAt: text("published_at"),
    updatedAtSource: text("updated_at_source"),
    discoveredAt: text("discovered_at").notNull(),
    extractedContent: text("extracted_content"),
    contentHash: text("content_hash"),
    wordCount: integer("word_count").notNull().default(0),
    readingTime: integer("reading_time").notNull().default(0),
    contentType: text("content_type"),
    difficulty: text("difficulty"),
    lifespan: text("lifespan"),
    featuredImageUrl: text("featured_image_url"),
    extractionStatus: text("extraction_status").notNull().default("pending"),
    isPublished: integer("is_published", { mode: "boolean" })
      .notNull()
      .default(false),
    publishedToFeedAt: text("published_to_feed_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("uq_articles_normalized_url").on(table.normalizedUrl),
    index("idx_articles_content_hash").on(table.contentHash),
    index("idx_articles_published_at").on(table.publishedAt),
    index("idx_articles_extraction_status").on(table.extractionStatus),
    index("idx_articles_is_published").on(table.isPublished),
  ]
);

export const articleSources = sqliteTable(
  "article_sources",
  {
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    sourceId: text("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    sourceUrl: text("source_url").notNull(),
    discoveredAt: text("discovered_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.articleId, table.sourceId] })]
);

export const topics = sqliteTable(
  "topics",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    parentId: text("parent_id"),
  },
  (table) => [uniqueIndex("uq_topics_slug").on(table.slug)]
);

export const technologies = sqliteTable(
  "technologies",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
  },
  (table) => [uniqueIndex("uq_technologies_slug").on(table.slug)]
);

export const articleTopics = sqliteTable(
  "article_topics",
  {
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    confidence: real("confidence").notNull().default(1.0),
  },
  (table) => [primaryKey({ columns: [table.articleId, table.topicId] })]
);

export const articleTechnologies = sqliteTable(
  "article_technologies",
  {
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    technologyId: text("technology_id")
      .notNull()
      .references(() => technologies.id, { onDelete: "cascade" }),
    confidence: real("confidence").notNull().default(1.0),
  },
  (table) => [primaryKey({ columns: [table.articleId, table.technologyId] })]
);

export const articleEvaluations = sqliteTable(
  "article_evaluations",
  {
    id: text("id").primaryKey(),
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    contentHash: text("content_hash").notNull(),
    technicalDepth: integer("technical_depth").notNull(),
    educationalValue: integer("educational_value").notNull(),
    practicalApplicability: integer("practical_applicability").notNull(),
    originality: integer("originality").notNull(),
    sourceCredibility: integer("source_credibility").notNull(),
    qualityScore: real("quality_score").notNull(),
    summary: text("summary").notNull(),
    learningOutcomes: text("learning_outcomes").notNull(),
    problemStatement: text("problem_statement").notNull(),
    technicalApproach: text("technical_approach").notNull(),
    architectureOverview: text("architecture_overview"),
    tradeOffs: text("trade_offs"),
    keyConcepts: text("key_concepts").notNull(),
    whyItMatters: text("why_it_matters"),
    potentialOutdatedness: text("potential_outdatedness"),
    evaluationExplanation: text("evaluation_explanation").notNull(),
    evaluationModel: text("evaluation_model").notNull(),
    promptVersion: text("prompt_version").notNull(),
    evaluationType: text("evaluation_type").notNull(),
    evaluatedAt: text("evaluated_at").notNull(),
  },
  (table) => [
    uniqueIndex("uq_eval_article_hash_prompt").on(
      table.articleId,
      table.contentHash,
      table.promptVersion
    ),
    index("idx_eval_quality_score").on(table.qualityScore),
  ]
);

export const interestProfiles = sqliteTable("interest_profiles", {
  id: text("id").primaryKey(),
  profileName: text("profile_name").notNull(),
  currentLearningGoals: text("current_learning_goals").notNull(),
  preferredDifficulty: text("preferred_difficulty")
    .notNull()
    .default("intermediate"),
  dailyRecommendationCount: integer("daily_recommendation_count")
    .notNull()
    .default(8),
  publicFeedEnabled: integer("public_feed_enabled", { mode: "boolean" })
    .notNull()
    .default(false),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const topicPreferences = sqliteTable(
  "topic_preferences",
  {
    id: text("id").primaryKey(),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    preferenceScore: real("preference_score").notNull().default(50),
  },
  (table) => [uniqueIndex("uq_topic_pref_topic_id").on(table.topicId)]
);

export const technologyPreferences = sqliteTable(
  "technology_preferences",
  {
    id: text("id").primaryKey(),
    technologyId: text("technology_id")
      .notNull()
      .references(() => technologies.id, { onDelete: "cascade" }),
    preferenceScore: real("preference_score").notNull().default(50),
  },
  (table) => [uniqueIndex("uq_tech_pref_tech_id").on(table.technologyId)]
);

export const readingStates = sqliteTable("reading_states", {
  articleId: text("article_id")
    .primaryKey()
    .references(() => articles.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("unread"),
  bookmarked: integer("bookmarked", { mode: "boolean" })
    .notNull()
    .default(false),
  personalNotes: text("personal_notes"),
  userRating: integer("user_rating"),
  completedAt: text("completed_at"),
  lastReadAt: text("last_read_at"),
  updatedAt: text("updated_at").notNull(),
});

export const collections = sqliteTable("collections", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: text("created_at").notNull(),
});

export const collectionItems = sqliteTable(
  "collection_items",
  {
    collectionId: text("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    addedAt: text("added_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.collectionId, table.articleId] })]
);

export const recommendationSets = sqliteTable(
  "recommendation_sets",
  {
    id: text("id").primaryKey(),
    recommendationDate: text("recommendation_date").notNull(),
    generatedAt: text("generated_at").notNull(),
    generationVersion: text("generation_version").notNull(),
  },
  (table) => [uniqueIndex("uq_rec_sets_date").on(table.recommendationDate)]
);

export const recommendationItems = sqliteTable(
  "recommendation_items",
  {
    id: text("id").primaryKey(),
    recommendationSetId: text("recommendation_set_id")
      .notNull()
      .references(() => recommendationSets.id, { onDelete: "cascade" }),
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    rank: integer("rank").notNull(),
    qualityScore: real("quality_score").notNull(),
    relevanceScore: real("relevance_score").notNull(),
    freshnessScore: real("freshness_score").notNull().default(50),
    diversityScore: real("diversity_score").notNull().default(50),
    finalScore: real("final_score").notNull(),
    recommendationReason: text("recommendation_reason").notNull(),
  },
  (table) => [
    uniqueIndex("uq_rec_items_set_article").on(
      table.recommendationSetId,
      table.articleId
    ),
    index("idx_rec_items_set_rank").on(table.recommendationSetId, table.rank),
  ]
);

export const recommendationFeedback = sqliteTable(
  "recommendation_feedback",
  {
    id: text("id").primaryKey(),
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    feedbackType: text("feedback_type").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_rec_feedback_article").on(table.articleId)]
);

export const pipelineJobs = sqliteTable(
  "pipeline_jobs",
  {
    id: text("id").primaryKey(),
    jobType: text("job_type").notNull(),
    status: text("status").notNull().default("pending"),
    payload: text("payload").notNull().default("{}"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    scheduledAt: text("scheduled_at").notNull(),
    lockedAt: text("locked_at"),
    lockExpiresAt: text("lock_expires_at"),
    lastError: text("last_error"),
    cursor: text("cursor"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_pipeline_jobs_status_sched").on(table.status, table.scheduledAt),
    index("idx_pipeline_jobs_type_status").on(table.jobType, table.status),
  ]
);

export const aiUsageDaily = sqliteTable("ai_usage_daily", {
  usageDate: text("usage_date").primaryKey(),
  neuronsUsed: integer("neurons_used").notNull().default(0),
  requestsCount: integer("requests_count").notNull().default(0),
  fallbackCount: integer("fallback_count").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});
