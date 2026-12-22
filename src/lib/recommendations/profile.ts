import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import {
  interestProfiles,
  technologies,
  technologyPreferences,
  topics,
  topicPreferences,
} from "@/src/db/schema";
import type { AppDatabase } from "@/src/db/client";
import { slugifyTag } from "../evaluation/schema";

const DEFAULT_TOPICS = [
  { name: "Distributed Systems", score: 85 },
  { name: "Databases", score: 85 },
  { name: "System Design", score: 85 },
  { name: "Cloud Infrastructure", score: 80 },
  { name: "AI Engineering", score: 80 },
  { name: "Software Architecture", score: 80 },
];

const DEFAULT_TECHNOLOGIES = [
  { name: "TypeScript", score: 85 },
  { name: "Go", score: 80 },
  { name: "Node.js", score: 80 },
  { name: "React", score: 75 },
  { name: "PostgreSQL", score: 80 },
  { name: "Cloudflare", score: 80 },
];

const DEFAULT_LEARNING_GOALS = [
  "Distributed systems consensus and replication internals",
  "Database storage engines and query optimization",
  "Edge-native serverless architecture and AI inference",
];

export async function ensureInterestProfile(db: AppDatabase) {
  const existing = await db.select().from(interestProfiles).limit(1);
  if (existing.length > 0) {
    return existing[0];
  }

  const now = new Date().toISOString();
  const id = "default-profile";

  await db
    .insert(interestProfiles)
    .values({
      id,
      profileName: "Personal Engineering Profile",
      currentLearningGoals: JSON.stringify(DEFAULT_LEARNING_GOALS),
      preferredDifficulty: "intermediate",
      dailyRecommendationCount: 2,
      publicFeedEnabled: false,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

  for (const t of DEFAULT_TOPICS) {
    const slug = slugifyTag(t.name);
    let [topicRow] = await db
      .select()
      .from(topics)
      .where(eq(topics.slug, slug))
      .limit(1);
    if (!topicRow) {
      const topicId = crypto.randomUUID();
      await db
        .insert(topics)
        .values({ id: topicId, name: t.name, slug })
        .onConflictDoNothing();
      [topicRow] = await db
        .select()
        .from(topics)
        .where(eq(topics.slug, slug))
        .limit(1);
    }
    await db
      .insert(topicPreferences)
      .values({
        id: crypto.randomUUID(),
        topicId: topicRow.id,
        preferenceScore: t.score,
      })
      .onConflictDoNothing();
  }

  for (const tech of DEFAULT_TECHNOLOGIES) {
    const slug = slugifyTag(tech.name);
    let [techRow] = await db
      .select()
      .from(technologies)
      .where(eq(technologies.slug, slug))
      .limit(1);
    if (!techRow) {
      const techId = crypto.randomUUID();
      await db
        .insert(technologies)
        .values({ id: techId, name: tech.name, slug })
        .onConflictDoNothing();
      [techRow] = await db
        .select()
        .from(technologies)
        .where(eq(technologies.slug, slug))
        .limit(1);
    }
    await db
      .insert(technologyPreferences)
      .values({
        id: crypto.randomUUID(),
        technologyId: techRow.id,
        preferenceScore: tech.score,
      })
      .onConflictDoNothing();
  }

  const [created] = await db.select().from(interestProfiles).limit(1);
  return created;
}
