"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import type { ArticleSummaryDto } from "@/src/lib/queries/articles";

interface ArticleCardProps {
  article: ArticleSummaryDto;
  showFeedback?: boolean;
  onUpdated?: () => void;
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
  showFeedback = false,
  onUpdated,
}: ArticleCardProps) {
  const [bookmarked, setBookmarked] = useState(article.bookmarked);
  const [status, setStatus] = useState(article.readingStatus);
  const [feedbackSent, setFeedbackSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function toggleBookmark() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/articles/${article.id}/bookmark`, {
        method: "POST",
      });
      if (res.ok) {
        const data = (await res.json()) as { bookmarked: boolean };
        setBookmarked(data.bookmarked);
        onUpdated?.();
      }
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(nextStatus: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/articles/${article.id}/reading-state`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        setStatus(nextStatus);
        onUpdated?.();
      }
    } finally {
      setBusy(false);
    }
  }

  async function sendFeedback(feedbackType: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/articles/${article.id}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedbackType }),
      });
      if (res.ok) {
        setFeedbackSent(feedbackType);
        onUpdated?.();
      }
    } finally {
      setBusy(false);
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
          {article.qualityScore !== null && (
            <span
              title={
                article.evaluationType === "heuristic"
                  ? "Heuristic Quality Score"
                  : "AI Quality Score"
              }
              className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200 dark:border-teal-800"
            >
              Q {Math.round(article.qualityScore)}
              {article.evaluationType === "heuristic" ? " (Heuristic)" : ""}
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

      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold leading-snug text-foreground">
          <Link
            href={`/articles/${article.id}`}
            className="hover:underline underline-offset-4"
          >
            {article.title}
          </Link>
        </h2>
        <a
          href={article.canonicalUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open original article"
          className="text-zinc-400 hover:text-foreground p-1 shrink-0"
          title="Open original publisher page"
        >
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>

      {article.recommendationReason && (
        <p className="mt-2 text-xs text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-900/50 rounded-md px-3 py-1.5">
          {article.recommendationReason}
        </p>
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

      <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleBookmark}
            disabled={busy}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border transition-colors ${
              bookmarked
                ? "bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300"
                : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-foreground"
            }`}
          >
            <Bookmark
              className={`w-3.5 h-3.5 ${bookmarked ? "fill-current" : ""}`}
            />
            {bookmarked ? "Saved" : "Bookmark"}
          </button>

          <select
            aria-label="Reading status"
            value={status}
            disabled={busy}
            onChange={(e) => updateStatus(e.target.value)}
            className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-background text-zinc-700 dark:text-zinc-300 text-xs"
          >
            <option value="unread">Unread</option>
            <option value="reading">Reading</option>
            <option value="completed">Completed</option>
            <option value="archived">Archived</option>
          </select>

          {status === "completed" && (
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Done
            </span>
          )}
        </div>

        {showFeedback && (
          <div className="flex items-center gap-1.5">
            {feedbackSent ? (
              <span className="text-zinc-500 italic">
                Feedback recorded ({labelize(feedbackSent)})
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => sendFeedback("more_like_this")}
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-foreground"
                  title="More like this"
                >
                  <ThumbsUp className="w-3 h-3" />
                  More
                </button>
                <button
                  type="button"
                  onClick={() => sendFeedback("less_like_this")}
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-foreground"
                  title="Less like this"
                >
                  <ThumbsDown className="w-3 h-3" />
                  Less
                </button>
                <button
                  type="button"
                  onClick={() => sendFeedback("already_familiar")}
                  disabled={busy}
                  className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-foreground"
                >
                  Familiar
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
