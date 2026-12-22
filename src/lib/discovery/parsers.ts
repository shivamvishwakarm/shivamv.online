import { XMLParser } from "fast-xml-parser";
import * as cheerio from "cheerio";
import { normalizeUrl } from "./url";
import type { DiscoveredCandidate } from "./types";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  trimValues: true,
});

function toArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function extractText(val: unknown): string {
  if (typeof val === "string") return val.trim();
  if (typeof val === "number") return String(val);
  if (val && typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if (typeof obj["#text"] === "string") return obj["#text"].trim();
    if (typeof obj["@_href"] === "string") return obj["@_href"].trim();
  }
  return "";
}

function parseIsoDate(raw: unknown): string | null {
  const str = extractText(raw);
  if (!str) return null;
  const parsed = Date.parse(str);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parses an RSS 2.0 / RDF or Atom XML feed into normalized discovery candidates.
 * Throws if XML is fundamentally malformed or contains no recognizable feed root.
 */
export function parseFeedXml(
  xml: string,
  baseUrl: string
): DiscoveredCandidate[] {
  if (!xml || !xml.trim()) {
    throw new Error("Empty feed XML");
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = xmlParser.parse(xml) as Record<string, unknown>;
  } catch (err) {
    throw new Error(
      `Malformed feed XML: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // RSS 2.0
  const rss = parsed.rss as Record<string, unknown> | undefined;
  if (rss?.channel) {
    const channel = rss.channel as Record<string, unknown>;
    const items = toArray(channel.item as Record<string, unknown>[]);
    return normalizeFeedItems(
      items.map((item) => ({
        title: extractText(item.title),
        url: extractText(item.link) || extractText(item.guid),
        publishedAt:
          parseIsoDate(item.pubDate) ?? parseIsoDate(item["dc:date"]),
        description: stripHtmlTags(
          extractText(item.description) ||
            extractText(item["content:encoded"])
        ),
      })),
      baseUrl
    );
  }

  // Atom
  const feed = parsed.feed as Record<string, unknown> | undefined;
  if (feed) {
    const entries = toArray(feed.entry as Record<string, unknown>[]);
    return normalizeFeedItems(
      entries.map((entry) => {
        const links = toArray(entry.link as Record<string, unknown>[]);
        const altLink =
          links.find((l) => l["@_rel"] === "alternate") ?? links[0];
        const url =
          (altLink && extractText(altLink["@_href"])) ||
          extractText(entry.link) ||
          extractText(entry.id);

        return {
          title: extractText(entry.title),
          url,
          publishedAt:
            parseIsoDate(entry.published) ?? parseIsoDate(entry.updated),
          description: stripHtmlTags(
            extractText(entry.summary) || extractText(entry.content)
          ),
        };
      }),
      baseUrl
    );
  }

  throw new Error("Unrecognized feed format: missing <rss> or <feed> root");
}

function normalizeFeedItems(
  rawItems: Array<{
    title: string;
    url: string;
    publishedAt: string | null;
    description: string;
  }>,
  baseUrl: string
): DiscoveredCandidate[] {
  const results: DiscoveredCandidate[] = [];
  const seen = new Set<string>();

  for (const item of rawItems) {
    if (!item.url) continue;
    let resolvedUrl: string;
    let normalizedUrl: string;
    try {
      resolvedUrl = new URL(item.url, baseUrl).toString();
      normalizedUrl = normalizeUrl(resolvedUrl);
    } catch {
      continue;
    }
    if (seen.has(normalizedUrl)) continue;
    seen.add(normalizedUrl);

    results.push({
      title: item.title || resolvedUrl,
      url: resolvedUrl,
      normalizedUrl,
      publishedAt: item.publishedAt,
      description: item.description ? item.description.slice(0, 500) : null,
    });
  }

  return results;
}

export interface ParsedSitemap {
  type: "urlset" | "sitemapindex";
  urls: Array<{ url: string; lastmod: string | null }>;
  childSitemaps: string[];
}

/**
 * Parses an XML Sitemap (`<urlset>`) or Sitemap Index (`<sitemapindex>`).
 */
export function parseSitemapXml(xml: string, baseUrl: string): ParsedSitemap {
  if (!xml || !xml.trim()) {
    throw new Error("Empty sitemap XML");
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = xmlParser.parse(xml) as Record<string, unknown>;
  } catch (err) {
    throw new Error(
      `Malformed sitemap XML: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const sitemapIndex = parsed.sitemapindex as
    | Record<string, unknown>
    | undefined;
  if (sitemapIndex) {
    const entries = toArray(sitemapIndex.sitemap as Record<string, unknown>[]);
    const childSitemaps: string[] = [];
    for (const entry of entries) {
      const loc = extractText(entry.loc);
      if (!loc) continue;
      try {
        childSitemaps.push(new URL(loc, baseUrl).toString());
      } catch {
        // skip invalid child URL
      }
    }
    return { type: "sitemapindex", urls: [], childSitemaps };
  }

  const urlset = parsed.urlset as Record<string, unknown> | undefined;
  if (urlset) {
    const entries = toArray(urlset.url as Record<string, unknown>[]);
    const urls: Array<{ url: string; lastmod: string | null }> = [];
    for (const entry of entries) {
      const loc = extractText(entry.loc);
      if (!loc) continue;
      try {
        urls.push({
          url: new URL(loc, baseUrl).toString(),
          lastmod: parseIsoDate(entry.lastmod),
        });
      } catch {
        // skip invalid URL
      }
    }
    return { type: "urlset", urls, childSitemaps: [] };
  }

  throw new Error(
    "Unrecognized sitemap format: missing <urlset> or <sitemapindex>"
  );
}

/**
 * Extracts likely article links from an HTML archive page using Cheerio.
 */
export function parseHtmlArchive(
  html: string,
  baseUrl: string
): DiscoveredCandidate[] {
  if (!html || !html.trim()) return [];
  const $ = cheerio.load(html);
  const base = new URL(baseUrl);
  const results: DiscoveredCandidate[] = [];
  const seen = new Set<string>();

  const anchors = $("article a[href], main a[href], h2 a[href], h3 a[href]");
  const fallbackAnchors = anchors.length > 0 ? anchors : $("a[href]");

  fallbackAnchors.each((_, el) => {
    const href = $(el).attr("href")?.trim();
    if (!href || href.startsWith("#") || href.startsWith("mailto:")) return;

    let resolved: URL;
    try {
      resolved = new URL(href, baseUrl);
    } catch {
      return;
    }

    if (resolved.hostname !== base.hostname) return;
    if (
      resolved.pathname === "/" ||
      resolved.pathname === base.pathname ||
      /\.(png|jpe?g|gif|svg|css|js|xml|json|pdf|ico)$/i.test(resolved.pathname)
    ) {
      return;
    }

    const normalizedUrl = normalizeUrl(resolved.toString());
    if (seen.has(normalizedUrl)) return;
    seen.add(normalizedUrl);

    const text = $(el).text().replace(/\s+/g, " ").trim();
    const title = text.length >= 6 ? text : resolved.pathname;

    results.push({
      title: title.slice(0, 240),
      url: resolved.toString(),
      normalizedUrl,
      publishedAt: null,
      description: null,
    });
  });

  return results;
}
