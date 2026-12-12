import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { collectionItems, collections } from "@/src/db/schema";

const createCollectionSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(400).optional().nullable(),
});

export async function GET(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const db = await getDb();
  const rows = await db
    .select({
      id: collections.id,
      name: collections.name,
      description: collections.description,
      createdAt: collections.createdAt,
      itemCount: sql<number>`count(${collectionItems.articleId})`,
    })
    .from(collections)
    .leftJoin(
      collectionItems,
      eq(collectionItems.collectionId, collections.id)
    )
    .groupBy(collections.id)
    .orderBy(asc(collections.name));

  return NextResponse.json({ items: rows });
}

export async function POST(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const body = await req.json();
  const parsed = createCollectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid collection", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = await getDb();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  await db.insert(collections).values({
    id,
    name: parsed.data.name,
    description: parsed.data.description ?? null,
    createdAt: now,
  });

  const [created] = await db
    .select()
    .from(collections)
    .where(eq(collections.id, id))
    .limit(1);

  return NextResponse.json({ collection: created }, { status: 201 });
}
