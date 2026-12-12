/** @jest-environment node */
import { createTestDb } from "@/src/db/test-db";
import { articles, readingStates, sources } from "@/src/db/schema";
import { getPublicCuratedArticles } from "@/src/lib/queries/articles";

describe("Public Curated Feed Isolation", () => {
  it("returns only explicitly published articles and never exposes private notes or reading state", async () => {
    const { db, close } = createTestDb();
    try {
      const now = new Date().toISOString();
      await db.insert(sources).values({
        id: "src-pub",
        name: "Engineering Blog",
        websiteUrl: "https://eng.example.com",
        category: "Engineering",
        createdAt: now,
        updatedAt: now,
      });

      await db.insert(articles).values([
        {
          id: "art-public",
          primarySourceId: "src-pub",
          title: "Publicly Shared Deep Dive",
          canonicalUrl: "https://eng.example.com/public",
          normalizedUrl: "https://eng.example.com/public",
          discoveredAt: now,
          extractionStatus: "extracted",
          isPublished: true,
          publishedToFeedAt: now,
          createdAt: now,
        },
        {
          id: "art-private",
          primarySourceId: "src-pub",
          title: "Private Unshared Article",
          canonicalUrl: "https://eng.example.com/private",
          normalizedUrl: "https://eng.example.com/private",
          discoveredAt: now,
          extractionStatus: "extracted",
          isPublished: false,
          createdAt: now,
        },
      ]);

      await db.insert(readingStates).values({
        articleId: "art-public",
        status: "completed",
        bookmarked: true,
        personalNotes: "SECRET PERSONAL NOTE THAT MUST NEVER LEAK",
        updatedAt: now,
      });

      const curated = await getPublicCuratedArticles(db);
      expect(curated).toHaveLength(1);
      expect(curated[0].id).toBe("art-public");

      const serialized = JSON.stringify(curated);
      expect(serialized).not.toContain("SECRET PERSONAL NOTE");
      expect(serialized).not.toContain("personalNotes");
      expect(serialized).not.toContain("bookmarked");
    } finally {
      close();
    }
  });
});
