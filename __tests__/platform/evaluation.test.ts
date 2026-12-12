/** @jest-environment node */
import { createTestDb } from "@/src/db/test-db";
import {
  aiUsageDaily,
  articleEvaluations,
  articles,
  articleTechnologies,
  articleTopics,
  sources,
} from "@/src/db/schema";
import { computeQualityScore } from "@/src/lib/evaluation/schema";
import { runEvaluationBatch } from "@/src/lib/evaluation/runner";
import { DAILY_NEURON_BUDGET } from "@/src/lib/evaluation/workers-ai";
import { eq } from "drizzle-orm";

describe("Article Evaluation Engine", () => {
  async function seedSampleArticle(db: ReturnType<typeof createTestDb>["db"]) {
    const now = new Date().toISOString();
    await db.insert(sources).values({
      id: "src-eval",
      name: "Cloudflare Engineering",
      websiteUrl: "https://blog.cloudflare.com",
      category: "Infrastructure",
      credibilityScore: 5,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(articles).values({
      id: "art-eval",
      primarySourceId: "src-eval",
      title: "Building Distributed Rate Limiting with Durable Objects",
      canonicalUrl: "https://blog.cloudflare.com/rate-limiting-do",
      normalizedUrl: "https://blog.cloudflare.com/rate-limiting-do",
      publisher: "Cloudflare",
      discoveredAt: now,
      extractedContent:
        "Token bucket algorithm, Durable Objects, Cloudflare Workers, latency p99 trade-offs and strong consistency.",
      contentHash: "hash-abc-123",
      wordCount: 1500,
      readingTime: 7,
      extractionStatus: "extracted",
      createdAt: now,
    });
  }

  it("computes exact weighted quality score (0-100)", () => {
    expect(
      computeQualityScore({
        technicalDepth: 5,
        educationalValue: 4,
        practicalApplicability: 4,
        originality: 4,
        sourceCredibility: 5,
      })
    ).toBe(88);
  });

  it("evaluates with Workers AI, validates JSON, caches, and links topics/techs", async () => {
    const { db, close } = createTestDb();
    try {
      await seedSampleArticle(db);

      const mockAi = {
        run: jest.fn(async () => ({
          response: JSON.stringify({
            technicalDepth: 5,
            educationalValue: 5,
            practicalApplicability: 4,
            originality: 4,
            sourceCredibility: 5,
            contentType: "architecture_deep_dive",
            difficulty: "advanced",
            lifespan: "evergreen",
            topics: ["Distributed Systems", "System Design"],
            technologies: ["Cloudflare", "TypeScript"],
            problemStatement: "Coordinating global rate limits with low latency.",
            technicalApproach: "Uses Durable Objects per key with sliding window.",
            architectureOverview: "Single-threaded actor per rate-limit bucket.",
            tradeOffs: "Strong consistency vs edge-local hop latency.",
            keyConcepts: ["Token Bucket", "Actor Model"],
            learningOutcomes: ["Design distributed rate limiters on edge actors"],
            summary: "Explains how Cloudflare implements distributed rate limiting.",
            whyItMatters: "Practical pattern for stateful edge coordination.",
            potentialOutdatedness: "",
            evaluationExplanation: "Deep architectural walkthrough with real trade-offs.",
          }),
        })),
      } as unknown as Ai;

      const res1 = await runEvaluationBatch(db, mockAi, 5);
      expect(res1.aiEvaluated).toBe(1);
      expect(res1.heuristicEvaluated).toBe(0);

      const evals = await db
        .select()
        .from(articleEvaluations)
        .where(eq(articleEvaluations.articleId, "art-eval"));
      expect(evals).toHaveLength(1);
      expect(evals[0].evaluationType).toBe("ai");
      expect(evals[0].qualityScore).toBe(93);

      const topicLinks = await db
        .select()
        .from(articleTopics)
        .where(eq(articleTopics.articleId, "art-eval"));
      expect(topicLinks).toHaveLength(2);

      const techLinks = await db
        .select()
        .from(articleTechnologies)
        .where(eq(articleTechnologies.articleId, "art-eval"));
      expect(techLinks).toHaveLength(2);

      // Second run should not re-evaluate cached article
      const res2 = await runEvaluationBatch(db, mockAi, 5);
      expect(res2.processed).toBe(0);
      expect((mockAi.run as jest.Mock).mock.calls).toHaveLength(1);
    } finally {
      close();
    }
  });

  it("falls back to deterministic heuristic on malformed AI response", async () => {
    const { db, close } = createTestDb();
    try {
      await seedSampleArticle(db);
      const badAi = {
        run: jest.fn(async () => ({ response: "not valid json at all" })),
      } as unknown as Ai;

      const res = await runEvaluationBatch(db, badAi, 5);
      expect(res.aiEvaluated).toBe(0);
      expect(res.heuristicEvaluated).toBe(1);

      const [ev] = await db.select().from(articleEvaluations);
      expect(ev.evaluationType).toBe("heuristic");
    } finally {
      close();
    }
  });

  it("skips Workers AI and uses heuristic fallback when daily quota is exhausted", async () => {
    const { db, close } = createTestDb();
    try {
      await seedSampleArticle(db);
      const today = new Date().toISOString().slice(0, 10);
      await db.insert(aiUsageDaily).values({
        usageDate: today,
        neuronsUsed: DAILY_NEURON_BUDGET,
        requestsCount: 50,
        fallbackCount: 0,
        updatedAt: new Date().toISOString(),
      });

      const mockAi = { run: jest.fn() } as unknown as Ai;
      const res = await runEvaluationBatch(db, mockAi, 5);
      expect(res.heuristicEvaluated).toBe(1);
      expect((mockAi.run as jest.Mock).mock.calls).toHaveLength(0);
    } finally {
      close();
    }
  });
});
