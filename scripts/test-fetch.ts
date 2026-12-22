import { createTestDb } from "../src/db/test-db";
import { seedDefaultSources } from "../src/lib/sources/registry";
import { discoverRecentForSource } from "../src/lib/discovery/runner";
import { runExtractionBatch } from "../src/lib/extraction/runner";
import { runEvaluationBatch } from "../src/lib/evaluation/runner";
import { generateDailyRecommendations } from "../src/lib/recommendations/generator";
import { getDailyFeed } from "../src/lib/queries/articles";
import { safeFetchText } from "../src/lib/net/safe-fetch";
import { extractArticleFromHtml } from "../src/lib/extraction/extractor";
import { evaluateHeuristic } from "../src/lib/evaluation/heuristic";
import { sources } from "../src/db/schema";
import { eq } from "drizzle-orm";

async function testSingleArticleUrl(articleUrl: string) {
  console.log(`\n1. Fetching article HTML: ${articleUrl}`);
  const res = await safeFetchText(articleUrl, {
    maxBytes: 1024 * 1024,
    timeoutMs: 10_000,
  });
  console.log(`   HTTP ${res.status} | Content-Type: ${res.contentType}`);

  console.log(`\n2. Extracting metadata & readable content...`);
  const extracted = await extractArticleFromHtml(res.body, res.url);
  console.log({
    title: extracted.title,
    canonicalUrl: extracted.canonicalUrl,
    author: extracted.author,
    publisher: extracted.publisher,
    publishedAt: extracted.publishedAt,
    wordCount: extracted.wordCount,
    readingTime: `${extracted.readingTime} min`,
    contentHash: extracted.contentHash,
    contentPreview: extracted.content.slice(0, 200) + "...",
  });

  console.log(`\n3. Running heuristic evaluation...`);
  const evaluation = evaluateHeuristic({
    title: extracted.title,
    description: extracted.description,
    content: extracted.content,
    wordCount: extracted.wordCount,
    publishedAt: extracted.publishedAt,
    sourceCredibility: 4,
    sourceCategory: "Engineering",
  });
  console.log({
    qualityScore: evaluation.qualityScore,
    contentType: evaluation.output.contentType,
    difficulty: evaluation.output.difficulty,
    lifespan: evaluation.output.lifespan,
    topics: evaluation.output.topics,
    technologies: evaluation.output.technologies,
    summary: evaluation.output.summary,
  });
}

async function testFullPipeline(sourceNameOrAll?: string) {
  const { db, close } = createTestDb();
  try {
    await seedDefaultSources(db);
    const allSources = await db.select().from(sources);
    const target = sourceNameOrAll
      ? allSources.find((s) =>
          s.name.toLowerCase().includes(sourceNameOrAll.toLowerCase())
        )
      : allSources[0];

    if (!target) {
      console.error(`No matching source found for "${sourceNameOrAll}"`);
      process.exitCode = 1;
      return;
    }

    console.log(
      `\n1. Discovering recent posts from "${target.name}" (${target.feedUrl ?? target.websiteUrl})...`
    );
    const discovery = await discoverRecentForSource(db, target);
    console.log("   Discovery result:", discovery);

    if (discovery.insertedCount === 0) {
      console.log("   No candidates discovered from this source.");
      return;
    }

    console.log(`\n2. Extracting up to 2 articles...`);
    const extraction = await runExtractionBatch(db, 2);
    console.log("   Extraction result:", extraction);

    console.log(`\n3. Evaluating extracted articles (heuristic mode)...`);
    const evaluation = await runEvaluationBatch(db, undefined, 2);
    console.log("   Evaluation result:", evaluation);

    console.log(`\n4. Generating daily 2-blog recommendation snapshot...`);
    const rec = await generateDailyRecommendations(db, { force: true });
    console.log("   Recommendation result:", rec);

    const feed = await getDailyFeed(db);
    console.log(`\n5. Final /api/feed output (${feed.items.length} items):`);
    for (const item of feed.items) {
      console.log({
        title: item.title,
        url: item.canonicalUrl,
        qualityScore: item.qualityScore,
        readingTime: `${item.readingTime} min`,
        topics: item.topics,
        technologies: item.technologies,
        reason: item.recommendationReason,
      });
    }

    // Ensure source row was updated cleanly
    const [updatedSource] = await db
      .select()
      .from(sources)
      .where(eq(sources.id, target.id));
    console.log(
      `\nSource stats: discovered=${updatedSource.totalDiscovered}, accepted=${updatedSource.totalAccepted}, lastError=${updatedSource.lastError}`
    );
  } finally {
    close();
  }
}

async function main() {
  const arg = process.argv[2];
  if (arg && (arg.startsWith("http://") || arg.startsWith("https://"))) {
    await testSingleArticleUrl(arg);
  } else {
    await testFullPipeline(arg);
  }
}

main().catch((err) => {
  console.error("Test fetch failed:", err);
  process.exitCode = 1;
});
