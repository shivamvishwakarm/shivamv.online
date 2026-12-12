import * as cheerio from "cheerio";
import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { normalizeUrl } from "../discovery/url";

export interface ExtractedArticleData {
  title: string;
  canonicalUrl: string;
  normalizedUrl: string;
  author: string | null;
  publisher: string | null;
  description: string | null;
  publishedAt: string | null;
  updatedAtSource: string | null;
  featuredImageUrl: string | null;
  tags: string[];
  content: string;
  wordCount: number;
  readingTime: number;
  contentHash: string;
}

function parseIsoOrNull(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const ts = Date.parse(trimmed);
  if (Number.isNaN(ts)) return null;
  return new Date(ts).toISOString();
}

export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function calculateReadingTime(wordCount: number): number {
  if (wordCount <= 0) return 0;
  return Math.max(1, Math.round(wordCount / 225));
}

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/**
 * Extracts article metadata and main readable text from HTML using Cheerio + Readability.
 * Returns normalized plain text (never raw untrusted HTML) for safe storage and analysis.
 */
export async function extractArticleFromHtml(
  html: string,
  pageUrl: string
): Promise<ExtractedArticleData> {
  if (!html || !html.trim()) {
    throw new Error("Empty HTML document");
  }

  const $ = cheerio.load(html);

  const rawCanonical =
    $('link[rel="canonical"]').attr("href") ||
    $('meta[property="og:url"]').attr("content") ||
    pageUrl;

  let canonicalUrl = pageUrl;
  try {
    canonicalUrl = new URL(rawCanonical, pageUrl).toString();
  } catch {
    canonicalUrl = pageUrl;
  }
  const normalizedUrl = normalizeUrl(canonicalUrl);

  const metaTitle =
    $('meta[property="og:title"]').attr("content") ||
    $('meta[name="twitter:title"]').attr("content") ||
    $("title").first().text() ||
    $("h1").first().text();

  const author =
    $('meta[name="author"]').attr("content") ||
    $('meta[property="article:author"]').attr("content") ||
    $('[rel="author"]').first().text() ||
    null;

  const publisher =
    $('meta[property="og:site_name"]').attr("content") || null;

  const description =
    $('meta[property="og:description"]').attr("content") ||
    $('meta[name="description"]').attr("content") ||
    null;

  const publishedAt =
    parseIsoOrNull(
      $('meta[property="article:published_time"]').attr("content")
    ) ??
    parseIsoOrNull($('meta[name="date"]').attr("content")) ??
    parseIsoOrNull($("time[datetime]").first().attr("datetime"));

  const updatedAtSource = parseIsoOrNull(
    $('meta[property="article:modified_time"]').attr("content")
  );

  const rawImage =
    $('meta[property="og:image"]').attr("content") ||
    $('meta[name="twitter:image"]').attr("content") ||
    null;
  let featuredImageUrl: string | null = null;
  if (rawImage) {
    try {
      featuredImageUrl = new URL(rawImage, pageUrl).toString();
    } catch {
      featuredImageUrl = null;
    }
  }

  const tagSet = new Set<string>();
  $('meta[property="article:tag"]').each((_, el) => {
    const t = $(el).attr("content")?.trim();
    if (t) tagSet.add(t);
  });
  const keywords = $('meta[name="keywords"]').attr("content");
  if (keywords) {
    for (const k of keywords.split(",")) {
      const trimmed = k.trim();
      if (trimmed) tagSet.add(trimmed);
    }
  }

  // Strip dangerous/noisy elements before Readability
  $("script, style, noscript, iframe, svg, nav, footer, header").remove();

  let extractedText = "";
  let readabilityTitle = "";

  try {
    const { document } = parseHTML(html);
    const reader = new Readability(document as unknown as Document);
    const parsed = reader.parse();
    if (parsed) {
      readabilityTitle = parsed.title?.trim() ?? "";
      extractedText = cleanText(parsed.textContent ?? "");
    }
  } catch {
    // Fallback to cheerio main/article text below
  }

  if (!extractedText) {
    const fallbackRoot = $("article").first().length
      ? $("article").first()
      : $("main").first().length
        ? $("main").first()
        : $("body");
    extractedText = cleanText(fallbackRoot.text());
  }

  // Cap stored text at 32,000 chars to stay well within D1 free-tier storage
  const cappedContent = extractedText.slice(0, 32_000);
  const words = cappedContent ? cappedContent.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const readingTime = calculateReadingTime(wordCount);
  const contentHash = await sha256Hex(
    cappedContent.toLowerCase().slice(0, 16_000)
  );

  const finalTitle = cleanText(metaTitle || readabilityTitle) || canonicalUrl;

  return {
    title: finalTitle.slice(0, 300),
    canonicalUrl,
    normalizedUrl,
    author: author ? cleanText(author).slice(0, 160) : null,
    publisher: publisher ? cleanText(publisher).slice(0, 160) : null,
    description: description ? cleanText(description).slice(0, 600) : null,
    publishedAt,
    updatedAtSource,
    featuredImageUrl,
    tags: Array.from(tagSet).slice(0, 15),
    content: cappedContent,
    wordCount,
    readingTime,
    contentHash,
  };
}
