/** @jest-environment node */
import { createTestDb } from "@/src/db/test-db";
import { pipelineJobs } from "@/src/db/schema";
import {
  claimNextJob,
  completeJob,
  enqueueJob,
  failOrRetryJob,
  recoverExpiredLocks,
} from "@/src/lib/pipeline/jobs";
import { eq } from "drizzle-orm";

describe("Pipeline Jobs Reliability", () => {
  it("prevents concurrent double-claiming of the same pending job", async () => {
    const { db, close } = createTestDb();
    try {
      const jobId = await enqueueJob(db, {
        jobType: "recent_discovery",
        payload: { sourceId: "src-1" },
      });

      const claim1 = await claimNextJob(db, "recent_discovery");
      const claim2 = await claimNextJob(db, "recent_discovery");

      expect(claim1?.id).toBe(jobId);
      expect(claim2).toBeNull();

      await completeJob(db, jobId);
      const [row] = await db
        .select()
        .from(pipelineJobs)
        .where(eq(pipelineJobs.id, jobId));
      expect(row.status).toBe("completed");
    } finally {
      close();
    }
  });

  it("recovers expired execution locks and retries with backoff up to maxAttempts", async () => {
    const { db, close } = createTestDb();
    try {
      const t0 = new Date("2026-01-01T00:00:00.000Z");
      const jobId = await enqueueJob(db, {
        jobType: "article_extraction",
        maxAttempts: 2,
        scheduledAt: t0.toISOString(),
      });

      const claimed = await claimNextJob(
        db,
        "article_extraction",
        30_000,
        t0
      );
      expect(claimed).not.toBeNull();
      expect(claimed!.attempts).toBe(1);

      // Simulate worker crash: time advances past lockExpiresAt (30s)
      const tExpired = new Date("2026-01-01T00:01:00.000Z");
      const recovered = await recoverExpiredLocks(db, tExpired.toISOString());
      expect(recovered).toBe(1);

      const reclaimed = await claimNextJob(
        db,
        "article_extraction",
        30_000,
        tExpired
      );
      expect(reclaimed?.attempts).toBe(2);

      // Failing on attempt 2 (maxAttempts = 2) should mark as failed permanently
      const outcome = await failOrRetryJob(
        db,
        reclaimed!,
        "HTTP 503",
        tExpired
      );
      expect(outcome).toBe("failed");

      const [finalRow] = await db
        .select()
        .from(pipelineJobs)
        .where(eq(pipelineJobs.id, jobId));
      expect(finalRow.status).toBe("failed");
      expect(finalRow.lastError).toBe("HTTP 503");
    } finally {
      close();
    }
  });
});
