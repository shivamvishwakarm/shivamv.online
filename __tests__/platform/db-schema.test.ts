/** @jest-environment node */
import { createTestDb } from "@/src/db/test-db";
import { sources, articles } from "@/src/db/schema";

describe("Database Schema & Migrations", () => {
  it("applies all migrations and supports FTS5 triggers", async () => {
    const { db, sqlite, close } = createTestDb();
    try {
      const now = new Date().toISOString();
      await db.insert(sources).values({
        id: "src-1",
        name: "Cloudflare Engineering",
        websiteUrl: "https://blog.cloudflare.com",
        category: "Infrastructure",
        discoveryMethod: "rss",
        createdAt: now,
        updatedAt: now,
      });

      await db.insert(articles).values({
        id: "art-1",
        primarySourceId: "src-1",
        title: "How Cloudflare Workers Run at the Edge",
        canonicalUrl: "https://blog.cloudflare.com/workers-edge",
        normalizedUrl: "https://blog.cloudflare.com/workers-edge",
        publisher: "Cloudflare",
        discoveredAt: now,
        extractedContent: "Isolates, V8 engine, zero cold starts, distributed edge.",
        createdAt: now,
      });

      const ftsRows = sqlite
        .prepare("SELECT article_id FROM articles_fts WHERE articles_fts MATCH ?")
        .all("isolates") as Array<{ article_id: string }>;

      expect(ftsRows).toHaveLength(1);
      expect(ftsRows[0].article_id).toBe("art-1");
    } finally {
      close();
    }
  });
});
