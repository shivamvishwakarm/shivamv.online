import crypto from "node:crypto";
import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
import { pipelineJobs } from "@/src/db/schema";
import type { AppDatabase } from "@/src/db/client";

export type JobType =
  | "recent_discovery"
  | "historical_backfill"
  | "article_extraction"
  | "article_evaluation"
  | "recommendation_generation";

export type JobStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "paused";

export interface EnqueueJobOptions {
  jobType: JobType;
  payload?: Record<string, unknown>;
  maxAttempts?: number;
  scheduledAt?: string;
  cursor?: string | null;
}

export async function enqueueJob(
  db: AppDatabase,
  options: EnqueueJobOptions
): Promise<string> {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  await db.insert(pipelineJobs).values({
    id,
    jobType: options.jobType,
    status: "pending",
    payload: JSON.stringify(options.payload ?? {}),
    attempts: 0,
    maxAttempts: options.maxAttempts ?? 3,
    scheduledAt: options.scheduledAt ?? now,
    cursor: options.cursor ?? null,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

/**
 * Recovers jobs whose execution lock expired (e.g. Worker crashed or timed out)
 * by resetting them back to `pending` so they can be retried.
 */
export async function recoverExpiredLocks(
  db: AppDatabase,
  nowIso: string = new Date().toISOString()
): Promise<number> {
  const expired = await db
    .select({ id: pipelineJobs.id })
    .from(pipelineJobs)
    .where(
      and(
        eq(pipelineJobs.status, "running"),
        lte(pipelineJobs.lockExpiresAt, nowIso)
      )
    );

  if (expired.length === 0) return 0;

  for (const job of expired) {
    await db
      .update(pipelineJobs)
      .set({
        status: "pending",
        lockedAt: null,
        lockExpiresAt: null,
        lastError: "Recovered from expired execution lock",
        updatedAt: nowIso,
      })
      .where(
        and(eq(pipelineJobs.id, job.id), eq(pipelineJobs.status, "running"))
      );
  }

  return expired.length;
}

/**
 * Claims the next eligible pending job for a given jobType using optimistic
 * compare-and-set on `status = 'pending'` to prevent duplicate concurrent execution.
 */
export async function claimNextJob(
  db: AppDatabase,
  jobType: JobType,
  lockDurationMs: number = 60_000,
  now: Date = new Date()
) {
  const nowIso = now.toISOString();
  await recoverExpiredLocks(db, nowIso);

  const candidates = await db
    .select()
    .from(pipelineJobs)
    .where(
      and(
        eq(pipelineJobs.jobType, jobType),
        eq(pipelineJobs.status, "pending"),
        lte(pipelineJobs.scheduledAt, nowIso),
        or(
          isNull(pipelineJobs.lockExpiresAt),
          lte(pipelineJobs.lockExpiresAt, nowIso)
        )
      )
    )
    .orderBy(asc(pipelineJobs.scheduledAt))
    .limit(5);

  const lockExpiresIso = new Date(now.getTime() + lockDurationMs).toISOString();

  for (const candidate of candidates) {
    const updated = await db
      .update(pipelineJobs)
      .set({
        status: "running",
        attempts: candidate.attempts + 1,
        lockedAt: nowIso,
        lockExpiresAt: lockExpiresIso,
        updatedAt: nowIso,
      })
      .where(
        and(
          eq(pipelineJobs.id, candidate.id),
          eq(pipelineJobs.status, "pending")
        )
      )
      .returning();

    if (updated.length > 0) {
      return updated[0];
    }
  }

  return null;
}

export async function completeJob(
  db: AppDatabase,
  jobId: string,
  cursor?: string | null
) {
  const nowIso = new Date().toISOString();
  await db
    .update(pipelineJobs)
    .set({
      status: "completed",
      lockedAt: null,
      lockExpiresAt: null,
      cursor: cursor !== undefined ? cursor : undefined,
      updatedAt: nowIso,
    })
    .where(eq(pipelineJobs.id, jobId));
}

export async function pauseJob(
  db: AppDatabase,
  jobId: string,
  cursor?: string | null
) {
  const nowIso = new Date().toISOString();
  await db
    .update(pipelineJobs)
    .set({
      status: "paused",
      lockedAt: null,
      lockExpiresAt: null,
      cursor: cursor !== undefined ? cursor : undefined,
      updatedAt: nowIso,
    })
    .where(eq(pipelineJobs.id, jobId));
}

/**
 * Marks a job as failed, or reschedules it with exponential backoff
 * if `attempts < maxAttempts`.
 */
export async function failOrRetryJob(
  db: AppDatabase,
  job: { id: string; attempts: number; maxAttempts: number },
  errorMessage: string,
  now: Date = new Date()
) {
  const nowIso = now.toISOString();
  if (job.attempts < job.maxAttempts) {
    // Exponential backoff: 60s, 240s, 960s...
    const backoffSeconds = 60 * Math.pow(4, Math.max(0, job.attempts - 1));
    const retryAt = new Date(
      now.getTime() + backoffSeconds * 1000
    ).toISOString();

    await db
      .update(pipelineJobs)
      .set({
        status: "pending",
        scheduledAt: retryAt,
        lockedAt: null,
        lockExpiresAt: null,
        lastError: errorMessage.slice(0, 500),
        updatedAt: nowIso,
      })
      .where(eq(pipelineJobs.id, job.id));
    return "retrying" as const;
  }

  await db
    .update(pipelineJobs)
    .set({
      status: "failed",
      lockedAt: null,
      lockExpiresAt: null,
      lastError: errorMessage.slice(0, 500),
      updatedAt: nowIso,
    })
    .where(eq(pipelineJobs.id, job.id));
  return "failed" as const;
}
