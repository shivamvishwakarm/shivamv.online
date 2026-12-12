/** @jest-environment node */
import { createTestDb } from "@/src/db/test-db";
import {
  articles,
  articleSources,
  discoveryCandidates,
  sources,
} from "@/src/db/schema";
import { extractArticleFromHtml } from "@/src/lib/extraction/extractor";
import { runExtractionBatch } from "@/src/lib/extraction/runner";
import { eq } from "drizzle-orm";

const SAMPLE_HTML = `<!doctype html>
<html>
  <head>
    <title>Inside Distributed Consensus</title>
    <link rel="canonical" href="https://eng.example.com/consensus?utm_source=feed" />
    <meta name="author" content="Ada Lovelace" />
    <meta property="og:site_name" content="Eng Blog" />
    <meta property="article:published_time" content="2025-10-01T08:00:00Z" />
    <meta name="description" content="How Raft handles leader election and log replication." />
  </head>
  <body>
    <article>
      <h1>Inside Distributed Consensus</h1>
      <p>Distributed consensus allows a cluster of machines to agree on a single state machine log even in the presence of network partitions and node crashes.</p>
      <p>In Raft, time is divided into terms of arbitrary length. Each term begins with an election in which one or more candidates attempt to become leader. Once a leader is elected, it replicates log entries to followers and advances the commit index once a majority acknowledges the entry.</p>
      <p>Operational trade-offs include heartbeat interval tuning, pre-vote extensions to avoid disruptive elections after partition heals, and snapshot compaction to bound disk growth.</p>
    </article>
  </body>
</html>`;

describe("Article Extraction", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("extracts metadata, canonical URL, word count, reading time, and content hash", async () => {
    const data = await extractArticleFromHtml(
      SAMPLE_HTML,
      "https://eng.example.com/raw"
    );

    expect(data.title).toBe("Inside Distributed Consensus");
    expect(data.normalizedUrl).toBe("https://eng.example.com/consensus");
    expect(data.author).toBe("Ada Lovelace");
    expect(data.publisher).toBe("Eng Blog");
    expect(data.publishedAt).toBe("2025-10-01T08:00:00.000Z");
    expect(data.wordCount).toBeGreaterThan(60);
    expect(data.readingTime).toBeGreaterThanOrEqual(1);
    expect(data.contentHash).toHaveLength(64);
  });

  it("handles missing metadata gracefully", async () => {
    const minimalHtml = `<html><body><main><p>${"word ".repeat(70)}</p></main></body></html>`;
    const data = await extractArticleFromHtml(
      minimalHtml,
      "https://eng.example.com/minimal"
    );
    expect(data.author).toBeNull();
    expect(data.publishedAt).toBeNull();
    expect(data.wordCount).toBe(70);
  });

  it("deduplicates same article across two sources and rejects thin content", async () => {
    const { db, close } = createTestDb();
    try {
      const now = new Date().toISOString();
      await db.insert(sources).values([
        {
          id: "s1",
          name: "Source One",
          websiteUrl: "https://eng.example.com",
          category: "Systems",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "s2",
          name: "Source Two",
          websiteUrl: "https://mirror.example.com",
          category: "Systems",
          createdAt: now,
          updatedAt: now,
        },
      ]);

      await db.insert(discoveryCandidates).values([
        {
          id: "c1",
          sourceId: "s1",
          title: "Consensus",
          url: "https://eng.example.com/consensus",
          normalizedUrl: "https://eng.example.com/consensus",
          discoveredAt: now,
          status: "pending",
          createdAt: now,
        },
        {
          id: "c2",
          sourceId: "s2",
          title: "Consensus Mirror",
          url: "https://mirror.example.com/consensus-copy",
          normalizedUrl: "https://mirror.example.com/consensus-copy",
          discoveredAt: now,
          status: "pending",
          createdAt: now,
        },
        {
          id: "c3",
          sourceId: "s1",
          title: "Empty",
          url: "https://eng.example.com/empty",
          normalizedUrl: "https://eng.example.com/empty",
          discoveredAt: now,
          status: "pending",
          createdAt: now,
        },
      ]);

      global.fetch = jest.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("empty")) {
          return new Response("<html><body><p>Too short</p></body></html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          });
        }
        return new Response(SAMPLE_HTML, {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }) as unknown as typeof fetch;

      const stats = await runExtractionBatch(db, 10);
      expect(stats.extracted).toBe(1);
      expect(stats.duplicates).toBe(1);
      expect(stats.rejected).toBe(1);

      const allArticles = await db.select().from(articles);
      expect(allArticles).toHaveLength(1);

      const attributions = await db
        .select()
        .from(articleSources)
        .where(eq(articleSources.articleId, allArticles[0].id));
      expect(attributions).toHaveLength(2);
    } finally {
      close();
    }
  });
});
