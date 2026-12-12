"use client";

import { useCallback, useEffect, useState } from "react";
import { Play, Plus, RefreshCw } from "lucide-react";
import { PlatformNav } from "@/components/intelligence/platform-nav";

interface SourceRow {
  id: string;
  name: string;
  websiteUrl: string;
  category: string;
  discoveryMethod: string;
  isActive: boolean;
  historicalEnabled: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  totalDiscovered: number;
  totalAccepted: number;
  backfillStatus: string;
}

interface PipelineMetrics {
  activeSources: number;
  pendingCandidates: number;
  failedCandidates: number;
  extractedArticles: number;
}

export default function SourcesPage() {
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [metrics, setMetrics] = useState<PipelineMetrics | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [runningBatch, setRunningBatch] = useState(false);

  const [newName, setNewName] = useState("");
  const [newWebsite, setNewWebsite] = useState("");
  const [newFeed, setNewFeed] = useState("");
  const [newCategory, setNewCategory] = useState("Engineering");

  const load = useCallback(async () => {
    const [srcRes, pipeRes] = await Promise.all([
      fetch("/api/sources"),
      fetch("/api/pipeline/jobs"),
    ]);
    if (srcRes.ok) {
      const d = (await srcRes.json()) as { items: SourceRow[] };
      setSources(d.items);
    }
    if (pipeRes.ok) {
      const p = (await pipeRes.json()) as { metrics: PipelineMetrics };
      setMetrics(p.metrics);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function syncSource(id: string) {
    setBusyId(id);
    try {
      await fetch(`/api/sources/${id}/sync`, { method: "POST" });
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function backfillSource(id: string) {
    setBusyId(id);
    try {
      await fetch(`/api/sources/${id}/backfill`, { method: "POST" });
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function runProcessingBatch() {
    setRunningBatch(true);
    try {
      await fetch("/api/pipeline/jobs", { method: "POST" });
      await load();
    } finally {
      setRunningBatch(false);
    }
  }

  async function addSource(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newWebsite.trim()) return;
    const res = await fetch("/api/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        websiteUrl: newWebsite.trim(),
        feedUrl: newFeed.trim() || null,
        category: newCategory.trim() || "Engineering",
        discoveryMethod: "rss",
      }),
    });
    if (res.ok) {
      setNewName("");
      setNewWebsite("");
      setNewFeed("");
      await load();
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Sources &amp; Ingestion Pipeline
            </h1>
            <p className="text-sm text-zinc-500 mt-1">
              Manage engineering blogs, research feeds, historical backfills,
              and bounded extraction/evaluation batches.
            </p>
          </div>
          <button
            type="button"
            onClick={runProcessingBatch}
            disabled={runningBatch}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900 text-xs font-medium"
          >
            <Play className="w-3.5 h-3.5" />
            {runningBatch ? "Processing..." : "Run Extraction & Eval Batch"}
          </button>
        </div>

        {metrics && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
              <div className="text-xs text-zinc-500">Active Sources</div>
              <div className="text-xl font-semibold mt-0.5">
                {metrics.activeSources}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
              <div className="text-xs text-zinc-500">Pending Candidates</div>
              <div className="text-xl font-semibold mt-0.5">
                {metrics.pendingCandidates}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
              <div className="text-xs text-zinc-500">Extracted Articles</div>
              <div className="text-xl font-semibold mt-0.5">
                {metrics.extractedArticles}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
              <div className="text-xs text-zinc-500">Failed Candidates</div>
              <div className="text-xl font-semibold mt-0.5">
                {metrics.failedCandidates}
              </div>
            </div>
          </div>
        )}

        <form
          onSubmit={addSource}
          className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 grid sm:grid-cols-5 gap-2 items-center"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Source name"
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
            required
          />
          <input
            type="url"
            value={newWebsite}
            onChange={(e) => setNewWebsite(e.target.value)}
            placeholder="https://blog.example.com"
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
            required
          />
          <input
            type="url"
            value={newFeed}
            onChange={(e) => setNewFeed(e.target.value)}
            placeholder="RSS/Atom URL"
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
          />
          <input
            type="text"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Category"
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Source
          </button>
        </form>

        <div className="space-y-3">
          {sources.map((src) => (
            <div
              key={src.id}
              className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">
                    {src.name}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                    {src.category}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-500">
                    {src.discoveryMethod}
                  </span>
                </div>
                <div className="text-xs text-zinc-500 flex flex-wrap gap-3">
                  <span>Discovered: {src.totalDiscovered}</span>
                  <span>Accepted: {src.totalAccepted}</span>
                  <span>Backfill: {src.backfillStatus}</span>
                  <span>
                    Last sync:{" "}
                    {src.lastSyncedAt
                      ? new Date(src.lastSyncedAt).toLocaleString()
                      : "Never"}
                  </span>
                </div>
                {src.lastError && (
                  <p className="text-xs text-red-600 dark:text-red-400">
                    Error: {src.lastError}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === src.id}
                  onClick={() => void syncSource(src.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${
                      busyId === src.id ? "animate-spin" : ""
                    }`}
                  />
                  Sync
                </button>
                {src.historicalEnabled && (
                  <button
                    type="button"
                    disabled={busyId === src.id}
                    onClick={() => void backfillSource(src.id)}
                    className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Backfill
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
