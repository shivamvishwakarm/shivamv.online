import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  articleTechnologies,
  articleTopics,
  recommendationFeedback,
  technologyPreferences,
  topicPreferences,
} from "@/src/db/schema";
import type { AppDatabase } from "@/src/db/client";

export const FEEDBACK_TYPES = [
  "more_like_this",
  "less_like_this",
  "not_relevant",
  "already_familiar",
  "too_basic",
  "too_advanced",
  "outdated",
  "interesting_later",
] as const;

export const feedbackSchema = z.object({
  feedbackType: z.enum(FEEDBACK_TYPES),
});

export type FeedbackType = z.infer<typeof feedbackSchema>["feedbackType"];

const FEEDBACK_DELTAS: Record<FeedbackType, number> = {
  more_like_this: 10,
  interesting_later: 4,
  less_like_this: -8,
  not_relevant: -12,
  already_familiar: -2,
  too_basic: -4,
  too_advanced: -2,
  outdated: -3,
};

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, v));
}

/**
 * Records explicit user feedback on an article and updates topic/technology
 * preference scores accordingly.
 */
export async function recordFeedback(
  db: AppDatabase,
  articleId: string,
  feedbackType: FeedbackType
) {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  await db.insert(recommendationFeedback).values({
    id,
    articleId,
    feedbackType,
    createdAt: now,
  });

  const delta = FEEDBACK_DELTAS[feedbackType];
  if (delta === 0) return { id, delta };

  const linkedTopics = await db
    .select({ topicId: articleTopics.topicId })
    .from(articleTopics)
    .where(eq(articleTopics.articleId, articleId));

  for (const { topicId } of linkedTopics) {
    const existing = await db
      .select()
      .from(topicPreferences)
      .where(eq(topicPreferences.topicId, topicId))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(topicPreferences)
        .set({ preferenceScore: clampScore(existing[0].preferenceScore + delta) })
        .where(eq(topicPreferences.id, existing[0].id));
    } else {
      await db.insert(topicPreferences).values({
        id: crypto.randomUUID(),
        topicId,
        preferenceScore: clampScore(50 + delta),
      });
    }
  }

  const linkedTechs = await db
    .select({ technologyId: articleTechnologies.technologyId })
    .from(articleTechnologies)
    .where(eq(articleTechnologies.articleId, articleId));

  for (const { technologyId } of linkedTechs) {
    const existing = await db
      .select()
      .from(technologyPreferences)
      .where(eq(technologyPreferences.technologyId, technologyId))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(technologyPreferences)
        .set({ preferenceScore: clampScore(existing[0].preferenceScore + delta) })
        .where(eq(technologyPreferences.id, existing[0].id));
    } else {
      await db.insert(technologyPreferences).values({
        id: crypto.randomUUID(),
        technologyId,
        preferenceScore: clampScore(50 + delta),
      });
    }
  }

  return { id, delta };
}
