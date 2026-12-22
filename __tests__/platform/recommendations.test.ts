/** @jest-environment node */
import { createTestDb } from "@/src/db/test-db";
import {
  articleEvaluations,
  articles,
  articleTopics,
  sources,
  topicPreferences,
  topics,
} from "@/src/db/schema";
import {
  computeTemporalUsefulness,
  selectDiverseRecommendations,
  type CandidateForScoring,
  type ScoringContext,
} from "@/src/lib/recommendations/scoring";
import { generateDailyRecommendations } from "@/src/lib/recommendations/generator";
import { recordFeedback } from "@/src/lib/recommendations/feedback";
import { eq } from "drizzle-orm";

describe("Recommendation Engine & Feedback", () => {
  it("gives evergreen historical articles high temporal usefulness without age penalty", () => {
    const nowMs = Date.parse("2026-12-12T00:00:00Z");
    const evergreenScore = computeTemporalUsefulness(
      "evergreen",
      "architecture_deep_dive",
      "2021-05-01T00:00:00Z",
      nowMs
    );
    const oldAnnouncementScore = computeTemporalUsefulness(
      "time_sensitive",
      "product_announcement",
      "2021-05-01T00:00:00Z",
      nowMs
    );

    expect(evergreenScore).toBeGreaterThanOrEqual(80);
    expect(oldAnnouncementScore).toBeLessThanOrEqual(25);
  });

  it("enforces source diversity (maxPerSource) and skips low-quality or completed items", () => {
    const ctx: ScoringContext = {
      topicScores: new Map([["distributed systems", 90]]),
      techScores: new Map([["go", 85]]),
      learningGoals: ["distributed systems"],
      preferredDifficulty: "intermediate",
      nowMs: Date.parse("2026-12-12T00:00:00Z"),
    };

    const candidates: CandidateForScoring[] = [
      // 3 articles from source A -> max 2 should be picked
      ...["a1", "a2", "a3"].map((id, idx) => ({
        articleId: id,
        sourceId: "src-a",
        sourceName: "Source A",
        title: `Distributed Systems ${idx}`,
        publishedAt: "2026-12-10T00:00:00Z",
        discoveredAt: "2026-12-11T00:00:00Z",
        contentType: "architecture_deep_dive",
        difficulty: "advanced",
        lifespan: "evergreen",
        qualityScore: 90 - idx,
        summary: "Deep dive",
        topics: ["Distributed Systems"],
        technologies: ["Go"],
        feedbackTypes: [],
        readingStatus: null,
        bookmarked: false,
      })),
      // 1 completed article -> excluded
      {
        articleId: "done-1",
        sourceId: "src-b",
        sourceName: "Source B",
        title: "Already Read",
        publishedAt: "2026-12-10T00:00:00Z",
        discoveredAt: "2026-12-11T00:00:00Z",
        contentType: "engineering_case_study",
        difficulty: "intermediate",
        lifespan: "evergreen",
        qualityScore: 95,
        summary: "Summary",
        topics: ["Distributed Systems"],
        technologies: [],
        feedbackTypes: [],
        readingStatus: "completed",
        bookmarked: false,
      },
      // 1 low-quality article -> excluded
      {
        articleId: "low-1",
        sourceId: "src-c",
        sourceName: "Source C",
        title: "Fluff",
        publishedAt: "2026-12-10T00:00:00Z",
        discoveredAt: "2026-12-11T00:00:00Z",
        contentType: "engineering_opinion",
        difficulty: "beginner",
        lifespan: "time_sensitive",
        qualityScore: 30,
        summary: "Low quality",
        topics: ["General"],
        technologies: [],
        feedbackTypes: [],
        readingStatus: null,
        bookmarked: false,
      },
    ];

    const selected = selectDiverseRecommendations(candidates, ctx, {
      targetCount: 8,
      maxPerSource: 2,
      minQualityScore: 45,
    });

    expect(selected).toHaveLength(2);
    expect(selected.map((s) => s.candidate.articleId)).toEqual(["a1", "a2"]);
    expect(selected[0].reason).toContain("Recommended because");
  });

  it("generates daily snapshots and updates topic preferences on feedback", async () => {
    const { db, close } = createTestDb();
    try {
      const now = new Date().toISOString();
      await db.insert(sources).values({
        id: "src-1",
        name: "Cloudflare",
        websiteUrl: "https://blog.cloudflare.com",
        category: "Infrastructure",
        createdAt: now,
        updatedAt: now,
      });

      await db.insert(articles).values({
        id: "art-1",
        primarySourceId: "src-1",
        title: "Partitioning SQLite at Edge",
        canonicalUrl: "https://blog.cloudflare.com/sqlite-edge",
        normalizedUrl: "https://blog.cloudflare.com/sqlite-edge",
        discoveredAt: now,
        publishedAt: "2021-08-01T00:00:00Z",
        contentType: "architecture_deep_dive",
        difficulty: "advanced",
        lifespan: "evergreen",
        extractionStatus: "extracted",
        createdAt: now,
      });

      await db.insert(articleEvaluations).values({
        id: "ev-1",
        articleId: "art-1",
        contentHash: "h1",
        technicalDepth: 5,
        educationalValue: 5,
        practicalApplicability: 4,
        originality: 4,
        sourceCredibility: 5,
        qualityScore: 93,
        summary: "Partitioning SQLite on edge nodes.",
        learningOutcomes: '["Learn partitioning"]',
        problemStatement: "Scale SQLite",
        technicalApproach: "Consistent hashing",
        keyConcepts: '["Sharding"]',
        evaluationExplanation: "High depth",
        evaluationModel: "test",
        promptVersion: "v1.0.0",
        evaluationType: "ai",
        evaluatedAt: now,
      });

      await db.insert(topics).values({
        id: "t-1",
        name: "Databases",
        slug: "databases",
      });
      await db.insert(articleTopics).values({
        articleId: "art-1",
        topicId: "t-1",
        confidence: 1,
      });

      const gen = await generateDailyRecommendations(db, {
        dateStr: "2026-12-12",
      });
      expect(gen.count).toBe(1);
      expect(gen.cached).toBe(false);

      const cachedGen = await generateDailyRecommendations(db, {
        dateStr: "2026-12-12",
      });
      expect(cachedGen.cached).toBe(true);

      await recordFeedback(db, "art-1", "more_like_this");
      const [pref] = await db
        .select()
        .from(topicPreferences)
        .where(eq(topicPreferences.topicId, "t-1"));
      expect(pref.preferenceScore).toBeGreaterThan(50);
    } finally {
      close();
    }
  });
});
