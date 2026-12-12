import { safeFetchText } from "../net/safe-fetch";
import {
  parseFeedXml,
  parseHtmlArchive,
  parseSitemapXml,
} from "./parsers";
import { normalizeUrl } from "./url";
import type {
  DiscoveredCandidate,
  DiscoveryBatchResult,
  DiscoveryMethod,
  SourceAdapter,
  SourceConfig,
} from "./types";

interface SitemapCursor {
  /** Queue of child sitemap URLs remaining to visit */
  queue: string[];
  /** Offset within the current sitemap URL */
  offset: number;
  /** Current sitemap URL being paged through */
  currentSitemapUrl: string | null;
}

function encodeCursor(cursor: SitemapCursor): string {
  return JSON.stringify(cursor);
}

function decodeCursor(raw: string | null, defaultUrl: string): SitemapCursor {
  if (!raw) {
    return { queue: [], offset: 0, currentSitemapUrl: defaultUrl };
  }
  try {
    const parsed = JSON.parse(raw) as SitemapCursor;
    return {
      queue: Array.isArray(parsed.queue) ? parsed.queue : [],
      offset: typeof parsed.offset === "number" ? parsed.offset : 0,
      currentSitemapUrl: parsed.currentSitemapUrl ?? defaultUrl,
    };
  } catch {
    return { queue: [], offset: 0, currentSitemapUrl: defaultUrl };
  }
}

function deriveTitleFromUrl(urlStr: string): string {
  try {
    const pathname = new URL(urlStr).pathname;
    const slug = pathname.split("/").filter(Boolean).pop() ?? urlStr;
    return slug
      .replace(/[-_]+/g, " ")
      .replace(/\.\w+$/, "")
      .trim() || urlStr;
  } catch {
    return urlStr;
  }
}

export class FeedAdapter implements SourceAdapter {
  constructor(public readonly method: "rss" | "atom") {}

  async discoverRecent(source: SourceConfig): Promise<DiscoveredCandidate[]> {
    const targetUrl = source.feedUrl ?? source.websiteUrl;
    const res = await safeFetchText(targetUrl);
    return parseFeedXml(res.body, res.url);
  }

  async discoverHistorical(
    source: SourceConfig,
    cursor: string | null,
    batchLimit: number
  ): Promise<DiscoveryBatchResult> {
    // If the source also has a sitemapUrl, delegate historical backfill to SitemapAdapter
    if (source.sitemapUrl) {
      return new SitemapAdapter("sitemap").discoverHistorical(
        source,
        cursor,
        batchLimit
      );
    }
    const all = await this.discoverRecent(source);
    const offset = cursor ? Number(cursor) || 0 : 0;
    const slice = all.slice(offset, offset + batchLimit);
    const nextOffset = offset + slice.length;
    const hasMore = nextOffset < all.length;
    return {
      candidates: slice,
      nextCursor: hasMore ? String(nextOffset) : null,
      hasMore,
    };
  }
}

export class SitemapAdapter implements SourceAdapter {
  constructor(public readonly method: "sitemap" | "sitemap_index") {}

  async discoverRecent(source: SourceConfig): Promise<DiscoveredCandidate[]> {
    if (source.feedUrl) {
      const res = await safeFetchText(source.feedUrl);
      return parseFeedXml(res.body, res.url);
    }
    const batch = await this.discoverHistorical(source, null, 25);
    return batch.candidates;
  }

  async discoverHistorical(
    source: SourceConfig,
    rawCursor: string | null,
    batchLimit: number
  ): Promise<DiscoveryBatchResult> {
    const rootSitemapUrl = source.sitemapUrl ?? source.websiteUrl;
    const state = decodeCursor(rawCursor, rootSitemapUrl);

    const candidates: DiscoveredCandidate[] = [];
    let guard = 0;

    while (candidates.length < batchLimit && state.currentSitemapUrl && guard < 5) {
      guard += 1;
      const res = await safeFetchText(state.currentSitemapUrl);
      const parsed = parseSitemapXml(res.body, res.url);

      if (parsed.type === "sitemapindex") {
        // Enqueue child sitemaps and advance to the first one
        const remaining = [...parsed.childSitemaps, ...state.queue];
        state.currentSitemapUrl = remaining.shift() ?? null;
        state.queue = remaining;
        state.offset = 0;
        continue;
      }

      const remainingSpace = batchLimit - candidates.length;
      const slice = parsed.urls.slice(
        state.offset,
        state.offset + remainingSpace
      );

      for (const item of slice) {
        try {
          const normalizedUrl = normalizeUrl(item.url);
          candidates.push({
            title: deriveTitleFromUrl(item.url),
            url: item.url,
            normalizedUrl,
            publishedAt: item.lastmod,
            description: null,
          });
        } catch {
          // skip invalid URLs
        }
      }

      const nextOffset = state.offset + slice.length;
      if (nextOffset < parsed.urls.length) {
        state.offset = nextOffset;
      } else {
        state.currentSitemapUrl = state.queue.shift() ?? null;
        state.offset = 0;
      }
    }

    const hasMore = Boolean(state.currentSitemapUrl || state.queue.length > 0);
    return {
      candidates,
      nextCursor: hasMore ? encodeCursor(state) : null,
      hasMore,
    };
  }
}

export class HtmlArchiveAdapter implements SourceAdapter {
  public readonly method: DiscoveryMethod = "archive";

  async discoverRecent(source: SourceConfig): Promise<DiscoveredCandidate[]> {
    const targetUrl = source.archiveUrl ?? source.websiteUrl;
    const res = await safeFetchText(targetUrl);
    return parseHtmlArchive(res.body, res.url);
  }

  async discoverHistorical(
    source: SourceConfig,
    cursor: string | null,
    batchLimit: number
  ): Promise<DiscoveryBatchResult> {
    const all = await this.discoverRecent(source);
    const offset = cursor ? Number(cursor) || 0 : 0;
    const slice = all.slice(offset, offset + batchLimit);
    const nextOffset = offset + slice.length;
    const hasMore = nextOffset < all.length;
    return {
      candidates: slice,
      nextCursor: hasMore ? String(nextOffset) : null,
      hasMore,
    };
  }
}

export class JsonApiAdapter implements SourceAdapter {
  public readonly method: DiscoveryMethod = "api";

  async discoverRecent(source: SourceConfig): Promise<DiscoveredCandidate[]> {
    const targetUrl = source.feedUrl ?? source.archiveUrl ?? source.websiteUrl;
    const res = await safeFetchText(targetUrl);
    const data = JSON.parse(res.body) as
      | Array<Record<string, unknown>>
      | { items?: Array<Record<string, unknown>> };
    const items = Array.isArray(data) ? data : (data.items ?? []);
    const results: DiscoveredCandidate[] = [];
    for (const item of items) {
      const rawUrl = String(item.url ?? item.link ?? "");
      if (!rawUrl) continue;
      try {
        const resolved = new URL(rawUrl, res.url).toString();
        results.push({
          title: String(item.title ?? resolved),
          url: resolved,
          normalizedUrl: normalizeUrl(resolved),
          publishedAt:
            typeof item.published_at === "string"
              ? item.published_at
              : typeof item.date_published === "string"
                ? item.date_published
                : null,
          description:
            typeof item.summary === "string"
              ? item.summary.slice(0, 500)
              : null,
        });
      } catch {
        continue;
      }
    }
    return results;
  }

  async discoverHistorical(
    source: SourceConfig,
    cursor: string | null,
    batchLimit: number
  ): Promise<DiscoveryBatchResult> {
    const all = await this.discoverRecent(source);
    const offset = cursor ? Number(cursor) || 0 : 0;
    const slice = all.slice(offset, offset + batchLimit);
    const nextOffset = offset + slice.length;
    const hasMore = nextOffset < all.length;
    return {
      candidates: slice,
      nextCursor: hasMore ? String(nextOffset) : null,
      hasMore,
    };
  }
}

export function getSourceAdapter(method: string): SourceAdapter {
  switch (method) {
    case "rss":
      return new FeedAdapter("rss");
    case "atom":
      return new FeedAdapter("atom");
    case "sitemap":
      return new SitemapAdapter("sitemap");
    case "sitemap_index":
      return new SitemapAdapter("sitemap_index");
    case "archive":
      return new HtmlArchiveAdapter();
    case "api":
      return new JsonApiAdapter();
    default:
      return new FeedAdapter("rss");
  }
}
