import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { sources } from "@/src/db/schema";
import { discoverRecentForSource } from "@/src/lib/discovery/runner";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const { id } = await context.params;
  const db = await getDb();
  const [source] = await db
    .select()
    .from(sources)
    .where(eq(sources.id, id))
    .limit(1);

  if (!source) {
    return NextResponse.json({ error: "Source not found" }, { status: 404 });
  }

  const stats = await discoverRecentForSource(db, source);
  return NextResponse.json(stats);
}
