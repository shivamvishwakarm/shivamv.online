import { NextRequest, NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import {
  articles,
  discoveryCandidates,
  pipelineJobs,
  sources,
} from "@/src/db/schema";
import { runExtractionBatch } from "@/src/lib/extraction/runner";
import { runEvaluationBatch } from "@/src/lib/evaluation/runner";
import { getTodayAiUsage } from "@/src/lib/evaluation/workers-ai";

export async function GET(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const db = await getDb();
  const jobs = await db
    .select()
    .from(pipelineJobs)
    .orderBy(desc(pipelineJobs.createdAt))
    .limit(30);

  const [pendingCandidates] = await db
    .select({ count: sql<number>`count(*)` })
    .from(discoveryCandidates)
    .where(eq(discoveryCandidates.status, "pending"));

  const [failedCandidates] = await db
    .select({ count: sql<number>`count(*)` })
    .from(discoveryCandidates)
    .where(eq(discoveryCandidates.status, "failed"));

  const [extractedArticles] = await db
    .select({ count: sql<number>`count(*)` })
    .from(articles)
    .where(eq(articles.extractionStatus, "extracted"));

  const [activeSources] = await db
    .select({ count: sql<number>`count(*)` })
    .from(sources)
    .where(eq(sources.isActive, true));

  const aiUsage = await getTodayAiUsage(db);

  return NextResponse.json({
    jobs,
    metrics: {
      activeSources: Number(activeSources?.count ?? 0),
      pendingCandidates: Number(pendingCandidates?.count ?? 0),
      failedCandidates: Number(failedCandidates?.count ?? 0),
      extractedArticles: Number(extractedArticles?.count ?? 0),
    },
    aiUsage,
  });
}

export async function POST(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const db = await getDb();
  let ai: Ai | undefined;
  try {
    const ctx = await getCloudflareContext({ async: true });
    ai = (ctx.env as { AI?: Ai })?.AI;
  } catch {
    ai = undefined;
  }

  const extraction = await runExtractionBatch(db, 5);
  const evaluation = await runEvaluationBatch(db, ai, 5);
  return NextResponse.json({ extraction, evaluation });
}
