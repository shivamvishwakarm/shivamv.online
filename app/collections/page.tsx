"use client";

import { useCallback, useEffect, useState } from "react";
import { FolderPlus } from "lucide-react";
import { PlatformNav } from "@/components/intelligence/platform-nav";

interface CollectionItem {
  id: string;
  name: string;
  description: string | null;
  itemCount: number;
  createdAt: string;
}

export default function CollectionsPage() {
  const [items, setItems] = useState<CollectionItem[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/collections");
    if (res.ok) {
      const data = (await res.json()) as { items: CollectionItem[] };
      setItems(data.items);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createCollection(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const res = await fetch("/api/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        description: description.trim() || null,
      }),
    });
    if (res.ok) {
      setName("");
      setDescription("");
      await load();
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Collections
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Organize articles into topic-focused reading lists like Distributed
            Systems, Database Internals, or Read Later.
          </p>
        </div>

        <form
          onSubmit={createCollection}
          className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 flex flex-wrap gap-2 items-center"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Collection name (e.g. Database Internals)"
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
            required
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description"
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900 text-xs font-medium"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Create
          </button>
        </form>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((col) => (
            <div
              key={col.id}
              className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-foreground">{col.name}</h2>
                <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                  {col.itemCount} articles
                </span>
              </div>
              {col.description && (
                <p className="text-xs text-zinc-500">{col.description}</p>
              )}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
