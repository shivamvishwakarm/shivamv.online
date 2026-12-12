/** @jest-environment node */
import { createTestDb } from "@/src/db/test-db";
import { discoveryCandidates, sources } from "@/src/db/schema";
import { normalizeUrl } from "@/src/lib/discovery/url";
import { assertSafePublicUrl, UnsafeUrlError } from "@/src/lib/net/safe-fetch";
import {
  parseFeedXml,
  parseHtmlArchive,
  parseSitemapXml,
} from "@/src/lib/discovery/parsers";
import { seedDefaultSources } from "@/src/lib/sources/registry";
import {
  backfillSourceBatch,
  discoverRecentForSource,
} from "@/src/lib/discovery/runner";
import { eq } from "drizzle-orm";

describe("URL Normalization & SSRF Protection", () => {
  it("normalizes tracking params, fragments, trailing slashes, and ports", () => {
    expect(
      normalizeUrl(
        "HTTPS://Blog.Cloudflare.com:443/workers-v8/?utm_source=hn&ref=twitter&id=42#top"
      )
    ).toBe("https://blog.cloudflare.com/workers-v8?id=42");

    expect(normalizeUrl("https://example.com/")).toBe("https://example.com/");
  });

  it("blocks private/loopback/link-local/non-http URLs", () => {
    expect(() => assertSafePublicUrl("http://localhost:3000/test")).toThrow(
      UnsafeUrlError
    );
    expect(() => assertSafePublicUrl("http://127.0.0.1/admin")).toThrow(
      UnsafeUrlError
    );
    expect(() => assertSafePublicUrl("http://169.254.169.254/latest")).toThrow(
      UnsafeUrlError
    );
    expect(() => assertSafePublicUrl("http://10.0.0.5/internal")).toThrow(
      UnsafeUrlError
    );
    expect(() => assertSafePublicUrl("file:///etc/passwd")).toThrow(
      UnsafeUrlError
    );
    expect(() =>
      assertSafePublicUrl("https://user:pass@example.com/feed")
    ).toThrow(UnsafeUrlError);
    expect(
      assertSafePublicUrl("https://blog.cloudflare.com/rss/").hostname
    ).toBe("blog.cloudflare.com");
  });
});

describe("Feed, Sitemap, and HTML Archive Parsers", () => {
  it("parses RSS 2.0 feeds including missing publication dates", () => {
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <title>Eng Blog</title>
          <item>
            <title>Distributed Locks</title>
            <link>https://eng.example.com/locks/?utm_source=rss</link>
            <pubDate>Mon, 01 Dec 2025 10:00:00 GMT</pubDate>
            <description><![CDATA[<p>Deep dive into fencing tokens.</p>]]></description>
          </item>
          <item>
            <title>Old Undated Post</title>
            <link>https://eng.example.com/undated</link>
          </item>
        </channel>
      </rss>`;

    const items = parseFeedXml(rss, "https://eng.example.com/rss.xml");
    expect(items).toHaveLength(2);
    expect(items[0].normalizedUrl).toBe("https://eng.example.com/locks");
    expect(items[0].publishedAt).toBe("2025-12-01T10:00:00.000Z");
    expect(items[0].description).toBe("Deep dive into fencing tokens.");
    expect(items[1].publishedAt).toBeNull();
  });

  it("parses Atom feeds", () => {
    const atom = `<?xml version="1.0" encoding="utf-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <title>Architecture</title>
        <entry>
          <title>Event Sourcing</title>
          <link rel="alternate" href="https://arch.example.com/event-sourcing" />
          <updated>2025-11-15T12:00:00Z</updated>
          <summary>Patterns for event logs.</summary>
        </entry>
      </feed>`;

    const items = parseFeedXml(atom, "https://arch.example.com/feed.atom");
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("Event Sourcing");
    expect(items[0].normalizedUrl).toBe(
      "https://arch.example.com/event-sourcing"
    );
  });

  it("rejects malformed or non-feed XML", () => {
    expect(() => parseFeedXml("<html><body>Not a feed</body></html>", "https://a.com")).toThrow();
    expect(() => parseFeedXml("", "https://a.com")).toThrow();
  });

  it("parses XML sitemaps and sitemap indexes", () => {
    const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
      <sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        <sitemap><loc>https://eng.example.com/sitemap-1.xml</loc></sitemap>
        <sitemap><loc>https://eng.example.com/sitemap-2.xml</loc></sitemap>
      </sitemapindex>`;
    const parsedIndex = parseSitemapXml(indexXml, "https://eng.example.com");
    expect(parsedIndex.type).toBe("sitemapindex");
    expect(parsedIndex.childSitemaps).toHaveLength(2);

    const urlsetXml = `<?xml version="1.0" encoding="UTF-8"?>
      <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        <url>
          <loc>https://eng.example.com/posts/raft</loc>
          <lastmod>2023-05-01</lastmod>
        </url>
      </urlset>`;
    const parsedUrls = parseSitemapXml(urlsetXml, "https://eng.example.com");
    expect(parsedUrls.type).toBe("urlset");
    expect(parsedUrls.urls[0].url).toBe("https://eng.example.com/posts/raft");
  });

  it("extracts article links from HTML archives", () => {
    const html = `<html><body><main>
      <article><h2><a href="/2024/consensus-protocols">Consensus Protocols</a></h2></article>
      <article><h2><a href="https://other.com/external">External</a></h2></article>
    </main></body></html>`;

    const items = parseHtmlArchive(html, "https://eng.example.com/archive");
    expect(items).toHaveLength(1);
    expect(items[0].normalizedUrl).toBe(
      "https://eng.example.com/2024/consensus-protocols"
    );
  });
});

describe("Source Registry, Recent Discovery & Resumable Backfill", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("seeds default sources idempotently", async () => {
    const { db, close } = createTestDb();
    try {
      const first = await seedDefaultSources(db);
      expect(first).toBeGreaterThanOrEqual(10);
      const second = await seedDefaultSources(db);
      expect(second).toBe(0);
    } finally {
      close();
    }
  });

  it("discovers recent articles and deduplicates repeated runs", async () => {
    const { db, close } = createTestDb();
    try {
      await seedDefaultSources(db);
      const [source] = await db.select().from(sources).limit(1);

      global.fetch = jest.fn(async () => {
        const xml = `<rss version="2.0"><channel>
          <item><title>Post A</title><link>https://blog.cloudflare.com/post-a?utm_source=x</link></item>
          <item><title>Post A Dup</title><link>https://blog.cloudflare.com/post-a/</link></item>
        </channel></rss>`;
        return new Response(xml, {
          status: 200,
          headers: { "content-type": "application/xml" },
        });
      }) as unknown as typeof fetch;

      const run1 = await discoverRecentForSource(db, source);
      expect(run1.error).toBeNull();
      expect(run1.insertedCount).toBe(1);

      const run2 = await discoverRecentForSource(db, source);
      expect(run2.insertedCount).toBe(0);
      expect(run2.duplicateCount).toBe(1);
    } finally {
      close();
    }
  });

  it("resumes historical backfill across bounded batches via sitemap index", async () => {
    const { db, close } = createTestDb();
    try {
      const now = new Date().toISOString();
      await db.insert(sources).values({
        id: "src-hist",
        name: "Hist Source",
        websiteUrl: "https://hist.example.com",
        category: "Systems",
        sitemapUrl: "https://hist.example.com/sitemap-index.xml",
        discoveryMethod: "sitemap_index",
        isActive: true,
        historicalEnabled: true,
        createdAt: now,
        updatedAt: now,
      });

      global.fetch = jest.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("sitemap-index.xml")) {
          return new Response(
            `<sitemapindex>
              <sitemap><loc>https://hist.example.com/s1.xml</loc></sitemap>
              <sitemap><loc>https://hist.example.com/s2.xml</loc></sitemap>
            </sitemapindex>`,
            { status: 200 }
          );
        }
        if (url.endsWith("s1.xml")) {
          return new Response(
            `<urlset>
              <url><loc>https://hist.example.com/p1</loc></url>
              <url><loc>https://hist.example.com/p2</loc></url>
              <url><loc>https://hist.example.com/p3</loc></url>
            </urlset>`,
            { status: 200 }
          );
        }
        return new Response(
          `<urlset>
            <url><loc>https://hist.example.com/p4</loc></url>
          </urlset>`,
          { status: 200 }
        );
      }) as unknown as typeof fetch;

      const [s0] = await db
        .select()
        .from(sources)
        .where(eq(sources.id, "src-hist"));
      const batch1 = await backfillSourceBatch(db, s0, 2);
      expect(batch1.insertedCount).toBe(2);
      expect(batch1.hasMore).toBe(true);

      const [s1] = await db
        .select()
        .from(sources)
        .where(eq(sources.id, "src-hist"));
      const batch2 = await backfillSourceBatch(db, s1, 5);
      expect(batch2.insertedCount).toBe(2);
      expect(batch2.hasMore).toBe(false);

      const allCandidates = await db
        .select()
        .from(discoveryCandidates)
        .where(eq(discoveryCandidates.sourceId, "src-hist"));
      expect(allCandidates).toHaveLength(4);
    } finally {
      close();
    }
  });
});
