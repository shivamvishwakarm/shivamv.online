"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Clock, ExternalLink, Loader2 } from "lucide-react";
import type { ArticleSummaryDto } from "@/src/lib/queries/articles";

interface ArticleCardProps {
  article: ArticleSummaryDto;
  canToggleRead?: boolean;
  onStatusChange?: (articleId: string, nextStatus: "completed" | "unread") => void;
}

function formatEditorialDate(
  publishedAt: string | null,
  discoveredAt: string,
  lifespan: string | null
): string {
  const discDate = new Date(discoveredAt);
  const discStr = discDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  if (!publishedAt) {
    return `Discovered ${discStr}${lifespan === "evergreen" ? " · Evergreen" : ""}`;
  }

  const pubDate = new Date(publishedAt);
  const pubYear = pubDate.getUTCFullYear();
  const discYear = discDate.getUTCFullYear();
  const pubStr = pubDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  if (pubYear < discYear) {
    return `Published in ${pubYear} · Discovered ${discStr}${
      lifespan === "evergreen" ? " · Evergreen" : ""
    }`;
  }

  return `${pubStr}${lifespan === "evergreen" ? " · Evergreen" : ""}`;
}

function labelize(raw: string | null): string {
  if (!raw) return "";
  return raw.replace(/_/g, " ");
}

export function ArticleCard({
  article,
  canToggleRead = false,
  onStatusChange,
}: ArticleCardProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isRead = article.readingStatus === "completed";

  async function handleToggleRead() {
    if (saving) return;
    setSaving(true);
    setError(null);
    const nextRead = !isRead;

    try {
      const res = await fetch("/api/articles/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId: article.id, read: nextRead }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error ?? "Unable to update read status.");
        return;
      }

      const data = (await res.json()) as {
        readingStatus: "completed" | "unread";
      };
      onStatusChange?.(article.id, data.readingStatus);
    } catch {
      setError("Network error while updating read status.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 bg-background hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400 mb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-zinc-800 dark:text-zinc-200">
            {article.publisher || article.sourceName}
          </span>
          {article.author && <span>· {article.author}</span>}
          <span>
            ·{" "}
            {formatEditorialDate(
              article.publishedAt,
              article.discoveredAt,
              article.lifespan
            )}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {canToggleRead ? (
            <button
              type="button"
              onClick={handleToggleRead}
              disabled={saving}
              aria-pressed={isRead}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors disabled:opacity-60 ${
                isRead
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                  : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700"
              }`}
            >
              {saving ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : isRead ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <Circle className="w-3 h-3" />
              )}
              {isRead ? "Read" : "Mark read"}
            </button>
          ) : (
            isRead && (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Read
              </span>
            )
          )}
          {article.qualityScore !== null && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
              Q {Math.round(article.qualityScore)}
            </span>
          )}
          {article.readingTime > 0 && (
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {article.readingTime} min
            </span>
          )}
        </div>
      </div>

      <h2 className="text-lg font-semibold leading-snug text-foreground">
        <a
          href={article.canonicalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 hover:underline underline-offset-4"
        >
          {article.title}
          <ExternalLink className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
        </a>
      </h2>

      {article.recommendationReason && (
        <p className="mt-2 text-xs text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-900/50 rounded-md px-3 py-1.5">
          {article.recommendationReason}
        </p>
      )}

      {error && (
        <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>
      )}

      {article.summary && (
        <p className="mt-2.5 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed line-clamp-3">
          {article.summary}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {article.contentType && (
          <span className="px-2 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 capitalize">
            {labelize(article.contentType)}
          </span>
        )}
        {article.difficulty && (
          <span className="px-2 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 capitalize">
            {labelize(article.difficulty)}
          </span>
        )}
        {article.topics.slice(0, 3).map((topic) => (
          <span
            key={topic}
            className="px-2 py-0.5 rounded text-[11px] bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
          >
            {topic}
          </span>
        ))}
        {article.technologies.slice(0, 4).map((tech) => (
          <span
            key={tech}
            className="px-2 py-0.5 rounded text-[11px] font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
          >
            {tech}
          </span>
        ))}
      </div>
    </article>
  );
}
