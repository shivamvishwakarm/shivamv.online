import { NextRequest, NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { sources } from "@/src/db/schema";
import {
  createSource,
  createSourceSchema,
  seedDefaultSources,
} from "@/src/lib/sources/registry";

export async function GET(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const db = await getDb();
  await seedDefaultSources(db);
  const items = await db.select().from(sources).orderBy(asc(sources.name));
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const body = await req.json();
  const parsed = createSourceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid source configuration", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = await getDb();
  const created = await createSource(db, parsed.data);
  return NextResponse.json({ source: created }, { status: 201 });
}
