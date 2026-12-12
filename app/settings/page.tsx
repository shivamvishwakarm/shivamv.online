"use client";

import { useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { PlatformNav } from "@/components/intelligence/platform-nav";

interface SettingsPayload {
  profile: {
    profileName: string;
    currentLearningGoals: string[];
    preferredDifficulty: string;
    dailyRecommendationCount: number;
    publicFeedEnabled: boolean;
  };
  topicPreferences: Array<{ id: string; name: string; score: number }>;
  technologyPreferences: Array<{ id: string; name: string; score: number }>;
  aiUsage: {
    usageDate: string;
    neuronsUsed: number;
    requestsCount: number;
    fallbackCount: number;
  };
}

export default function SettingsPage() {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [goalsText, setGoalsText] = useState("");
  const [dailyCount, setDailyCount] = useState(8);
  const [difficulty, setDifficulty] = useState("intermediate");
  const [publicFeedEnabled, setPublicFeedEnabled] = useState(false);
  const [topicPrefs, setTopicPrefs] = useState<
    Array<{ id: string; name: string; score: number }>
  >([]);
  const [techPrefs, setTechPrefs] = useState<
    Array<{ id: string; name: string; score: number }>
  >([]);
  const [saved, setSaved] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/settings/interests");
    if (res.ok) {
      const payload = (await res.json()) as SettingsPayload;
      setData(payload);
      setGoalsText(payload.profile.currentLearningGoals.join("\n"));
      setDailyCount(payload.profile.dailyRecommendationCount);
      setDifficulty(payload.profile.preferredDifficulty);
      setPublicFeedEnabled(payload.profile.publicFeedEnabled);
      setTopicPrefs(payload.topicPreferences);
      setTechPrefs(payload.technologyPreferences);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaved("");
    const goals = goalsText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    const res = await fetch("/api/settings/interests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentLearningGoals: goals,
        preferredDifficulty: difficulty,
        dailyRecommendationCount: dailyCount,
        publicFeedEnabled,
        topicScores: topicPrefs.map((t) => ({ id: t.id, score: t.score })),
        techScores: techPrefs.map((t) => ({ id: t.id, score: t.score })),
      }),
    });
    if (res.ok) {
      setSaved("Preferences saved.");
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Interest Profile &amp; Infrastructure
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Configure your engineering learning goals, topic weights, and
            monitor free-tier Workers AI quota usage.
          </p>
        </div>

        {data && (
          <section className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2">
            <h2 className="text-sm font-semibold text-foreground">
              Workers AI Daily Free-Tier Quota ({data.aiUsage.usageDate})
            </h2>
            <div className="text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap gap-4">
              <span>
                Neurons used: <strong>{data.aiUsage.neuronsUsed}</strong> /
                9,000 budget (10,000 free limit)
              </span>
              <span>AI Requests: {data.aiUsage.requestsCount}</span>
              <span>Heuristic Fallbacks: {data.aiUsage.fallbackCount}</span>
            </div>
            <div className="w-full h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-teal-600 dark:bg-teal-400"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((data.aiUsage.neuronsUsed / 9000) * 100)
                  )}%`,
                }}
              />
            </div>
          </section>
        )}

        <form onSubmit={saveSettings} className="space-y-6">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-foreground">
              Current Learning Goals (one per line)
            </label>
            <textarea
              rows={4}
              value={goalsText}
              onChange={(e) => setGoalsText(e.target.value)}
              className="w-full p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Daily Recommendations (3–15)
              </label>
              <input
                type="number"
                min={3}
                max={15}
                value={dailyCount}
                onChange={(e) => setDailyCount(Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Preferred Difficulty
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
                <option value="research_level">Research-level</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">
              Topic Weights
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {topicPrefs.map((tp, idx) => (
                <div
                  key={tp.id}
                  className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                >
                  <span className="text-xs font-medium">{tp.name}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={tp.score}
                    onChange={(e) => {
                      const next = [...topicPrefs];
                      next[idx] = { ...tp, score: Number(e.target.value) };
                      setTopicPrefs(next);
                    }}
                  />
                  <span className="text-xs w-7 text-right font-mono">
                    {tp.score}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">
              Technology Weights
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {techPrefs.map((tp, idx) => (
                <div
                  key={tp.id}
                  className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                >
                  <span className="text-xs font-medium font-mono">
                    {tp.name}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={tp.score}
                    onChange={(e) => {
                      const next = [...techPrefs];
                      next[idx] = { ...tp, score: Number(e.target.value) };
                      setTechPrefs(next);
                    }}
                  />
                  <span className="text-xs w-7 text-right font-mono">
                    {tp.score}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={publicFeedEnabled}
              onChange={(e) => setPublicFeedEnabled(e.target.checked)}
            />
            Enable Public Curated Feed visibility
          </label>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-teal-600 dark:text-teal-400">
              {saved}
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900 text-xs font-medium"
            >
              <Save className="w-3.5 h-3.5" />
              Save Preferences
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
