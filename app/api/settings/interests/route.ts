import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import {
  interestProfiles,
  technologies,
  technologyPreferences,
  topicPreferences,
  topics,
} from "@/src/db/schema";
import { ensureInterestProfile } from "@/src/lib/recommendations/profile";
import { getTodayAiUsage } from "@/src/lib/evaluation/workers-ai";

const updateInterestsSchema = z.object({
  profileName: z.string().min(1).max(100).optional(),
  currentLearningGoals: z.array(z.string().min(1).max(200)).max(15).optional(),
  preferredDifficulty: z
    .enum(["beginner", "intermediate", "advanced", "research_level"])
    .optional(),
  dailyRecommendationCount: z.number().int().min(3).max(15).optional(),
  publicFeedEnabled: z.boolean().optional(),
  topicScores: z
    .array(z.object({ id: z.string(), score: z.number().min(0).max(100) }))
    .optional(),
  techScores: z
    .array(z.object({ id: z.string(), score: z.number().min(0).max(100) }))
    .optional(),
});

export async function GET(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const db = await getDb();
  const profile = await ensureInterestProfile(db);

  const topicPrefs = await db
    .select({
      id: topicPreferences.id,
      topicId: topics.id,
      name: topics.name,
      score: topicPreferences.preferenceScore,
    })
    .from(topicPreferences)
    .innerJoin(topics, eq(topicPreferences.topicId, topics.id));

  const techPrefs = await db
    .select({
      id: technologyPreferences.id,
      technologyId: technologies.id,
      name: technologies.name,
      score: technologyPreferences.preferenceScore,
    })
    .from(technologyPreferences)
    .innerJoin(
      technologies,
      eq(technologyPreferences.technologyId, technologies.id)
    );

  const aiUsage = await getTodayAiUsage(db);

  return NextResponse.json({
    profile: {
      ...profile,
      currentLearningGoals: JSON.parse(profile.currentLearningGoals) as string[],
    },
    topicPreferences: topicPrefs,
    technologyPreferences: techPrefs,
    aiUsage,
  });
}

export async function PATCH(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const body = await req.json();
  const parsed = updateInterestsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid settings", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = await getDb();
  const profile = await ensureInterestProfile(db);
  const now = new Date().toISOString();

  await db
    .update(interestProfiles)
    .set({
      profileName: parsed.data.profileName ?? profile.profileName,
      currentLearningGoals: parsed.data.currentLearningGoals
        ? JSON.stringify(parsed.data.currentLearningGoals)
        : profile.currentLearningGoals,
      preferredDifficulty:
        parsed.data.preferredDifficulty ?? profile.preferredDifficulty,
      dailyRecommendationCount:
        parsed.data.dailyRecommendationCount ??
        profile.dailyRecommendationCount,
      publicFeedEnabled:
        parsed.data.publicFeedEnabled ?? profile.publicFeedEnabled,
      updatedAt: now,
    })
    .where(eq(interestProfiles.id, profile.id));

  if (parsed.data.topicScores) {
    for (const tp of parsed.data.topicScores) {
      await db
        .update(topicPreferences)
        .set({ preferenceScore: tp.score })
        .where(eq(topicPreferences.id, tp.id));
    }
  }

  if (parsed.data.techScores) {
    for (const tp of parsed.data.techScores) {
      await db
        .update(technologyPreferences)
        .set({ preferenceScore: tp.score })
        .where(eq(technologyPreferences.id, tp.id));
    }
  }

  return NextResponse.json({ ok: true });
}
