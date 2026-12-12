"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bookmark,
  ExternalLink,
  Globe,
  Save,
} from "lucide-react";
import { PlatformNav } from "@/components/intelligence/platform-nav";

interface ArticleDetailPayload {
  article: {
    id: string;
    title: string;
    canonicalUrl: string;
    author: string | null;
    publisher: string | null;
    description: string | null;
    publishedAt: string | null;
    discoveredAt: string;
    wordCount: number;
    readingTime: number;
    contentType: string | null;
    difficulty: string | null;
    lifespan: string | null;
    isPublished: boolean;
  };
  evaluation: {
    qualityScore: number;
    technicalDepth: number;
    educationalValue: number;
    practicalApplicability: number;
    originality: number;
    sourceCredibility: number;
    summary: string;
    problemStatement: string;
    technicalApproach: string;
    architectureOverview: string | null;
    tradeOffs: string | null;
    keyConcepts: string;
    learningOutcomes: string;
    whyItMatters: string | null;
    potentialOutdatedness: string | null;
    evaluationExplanation: string;
    evaluationModel: string;
    evaluationType: string;
  } | null;
  readingState: {
    status: string;
    bookmarked: boolean;
    personalNotes: string | null;
  };
  topics: string[];
  technologies: string[];
  sources: Array<{ sourceId: string; sourceName: string; sourceUrl: string }>;
}

interface CollectionRow {
  id: string;
  name: string;
}

export default function ArticleDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<ArticleDetailPayload | null>(null);
  const [collections, setCollections] = useState<CollectionRow[]>([]);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("unread");
  const [bookmarked, setBookmarked] = useState(false);
  const [isPublished, setIsPublished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");

  const load = useCallback(async () => {
    const [artRes, colRes] = await Promise.all([
      fetch(`/api/articles/${id}`),
      fetch("/api/collections"),
    ]);
    if (artRes.ok) {
      const payload = (await artRes.json()) as ArticleDetailPayload;
      setData(payload);
      setNotes(payload.readingState.personalNotes ?? "");
      setStatus(payload.readingState.status ?? "unread");
      setBookmarked(Boolean(payload.readingState.bookmarked));
      setIsPublished(Boolean(payload.article.isPublished));
    }
    if (colRes.ok) {
      const colData = (await colRes.json()) as { items: CollectionRow[] };
      setCollections(colData.items);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveReadingState(nextStatus = status, nextNotes = notes) {
    setSaving(true);
    setSavedNotice("");
    try {
      const res = await fetch(`/api/articles/${id}/reading-state`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, personalNotes: nextNotes }),
      });
      if (res.ok) {
        setSavedNotice("Saved privately");
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleBookmark() {
    const res = await fetch(`/api/articles/${id}/bookmark`, { method: "POST" });
    if (res.ok) {
      const d = (await res.json()) as { bookmarked: boolean };
      setBookmarked(d.bookmarked);
    }
  }

  async function togglePublish() {
    const endpoint = isPublished
      ? `/api/articles/${id}/unpublish`
      : `/api/articles/${id}/publish`;
    const res = await fetch(endpoint, { method: "POST" });
    if (res.ok) {
      const d = (await res.json()) as { isPublished: boolean };
      setIsPublished(d.isPublished);
    }
  }

  async function addToCollection(collectionId: string) {
    if (!collectionId) return;
    await fetch(`/api/collections/${collectionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addArticleId: id }),
    });
    setSavedNotice("Added to collection");
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-background">
        <PlatformNav />
        <main className="max-w-3xl mx-auto px-4 py-12 text-sm text-zinc-500">
          Loading article intelligence...
        </main>
      </div>
    );
  }

  const { article, evaluation, topics, technologies } = data;
  const learningOutcomes: string[] = evaluation
    ? (JSON.parse(evaluation.learningOutcomes) as string[])
    : [];
  const keyConcepts: string[] = evaluation
    ? (JSON.parse(evaluation.keyConcepts) as string[])
    : [];

  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link
          href="/feed"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-foreground"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Daily Feed
        </Link>

        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span className="font-medium text-foreground">
              {article.publisher || "Unknown publisher"}
            </span>
            {article.author && <span>· {article.author}</span>}
            {article.publishedAt && (
              <span>
                · Published{" "}
                {new Date(article.publishedAt).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </span>
            )}
            <span>· {article.readingTime} min read</span>
            <span>· {article.wordCount} words</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {article.title}
          </h1>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={article.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900 text-xs font-medium hover:opacity-90"
            >
              Read Original Article
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              onClick={toggleBookmark}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                bookmarked
                  ? "bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300"
                  : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              {bookmarked ? "Saved" : "Bookmark"}
            </button>

            <button
              type="button"
              onClick={togglePublish}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                isPublished
                  ? "bg-teal-50 border-teal-300 text-teal-800 dark:bg-teal-950/40 dark:border-teal-800 dark:text-teal-300"
                  : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              {isPublished ? "Published to Curated Feed" : "Publish Publicly"}
            </button>

            {collections.length > 0 && (
              <select
                aria-label="Add to collection"
                defaultValue=""
                onChange={(e) => void addToCollection(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-xs"
              >
                <option value="" disabled>
                  + Add to collection
                </option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </header>

        <div className="flex flex-wrap gap-1.5">
          {topics.map((t) => (
            <span
              key={t}
              className="px-2.5 py-0.5 rounded-full text-xs bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
            >
              {t}
            </span>
          ))}
          {technologies.map((t) => (
            <span
              key={t}
              className="px-2.5 py-0.5 rounded-full text-xs font-mono border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
            >
              {t}
            </span>
          ))}
        </div>

        {evaluation ? (
          <section className="border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4 bg-zinc-50/40 dark:bg-zinc-900/20">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
                {evaluation.evaluationType === "heuristic"
                  ? "Heuristic Technical Overview"
                  : "AI Technical Overview"}
              </h2>
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                Quality Score: {Math.round(evaluation.qualityScore)}/100
              </span>
            </div>

            <p className="text-sm leading-relaxed text-foreground">
              {evaluation.summary}
            </p>

            <div className="grid sm:grid-cols-2 gap-4 text-sm pt-2">
              <div>
                <h3 className="text-xs font-semibold text-zinc-500 mb-1">
                  Problem Addressed
                </h3>
                <p className="text-zinc-700 dark:text-zinc-300">
                  {evaluation.problemStatement}
                </p>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-zinc-500 mb-1">
                  Technical Approach
                </h3>
                <p className="text-zinc-700 dark:text-zinc-300">
                  {evaluation.technicalApproach}
                </p>
              </div>
              {evaluation.architectureOverview && (
                <div>
                  <h3 className="text-xs font-semibold text-zinc-500 mb-1">
                    Architecture &amp; Design
                  </h3>
                  <p className="text-zinc-700 dark:text-zinc-300">
                    {evaluation.architectureOverview}
                  </p>
                </div>
              )}
              {evaluation.tradeOffs && (
                <div>
                  <h3 className="text-xs font-semibold text-zinc-500 mb-1">
                    Engineering Trade-offs
                  </h3>
                  <p className="text-zinc-700 dark:text-zinc-300">
                    {evaluation.tradeOffs}
                  </p>
                </div>
              )}
            </div>

            {learningOutcomes.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-zinc-500 mb-1">
                  Learning Outcomes
                </h3>
                <ul className="list-disc pl-5 text-sm text-zinc-700 dark:text-zinc-300 space-y-1">
                  {learningOutcomes.map((lo) => (
                    <li key={lo}>{lo}</li>
                  ))}
                </ul>
              </div>
            )}

            {keyConcepts.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {keyConcepts.map((c) => (
                  <span
                    key={c}
                    className="px-2 py-0.5 rounded text-xs bg-background border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                  >
                    {c}
                  </span>
                ))}
              </div>
            )}

            <p className="text-[11px] text-zinc-400 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              Generated by {evaluation.evaluationModel} ·{" "}
              {evaluation.evaluationExplanation}
            </p>
          </section>
        ) : (
          <section className="border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 text-sm text-zinc-500">
            {article.description || "Evaluation pending."}
          </section>
        )}

        <section className="border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Private Reading State &amp; Notes
            </h2>
            <select
              aria-label="Reading status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                void saveReadingState(e.target.value, notes);
              }}
              className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-background text-xs"
            >
              <option value="unread">Unread</option>
              <option value="reading">Reading</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={5}
            placeholder="Write private engineering takeaways, architecture notes, or follow-up questions... (never exposed publicly)"
            className="w-full p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
          />

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-500">{savedNotice}</span>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveReadingState()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900 text-xs font-medium"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save Notes"}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
