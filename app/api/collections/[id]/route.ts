import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { collectionItems, collections } from "@/src/db/schema";

const patchCollectionSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(400).nullable().optional(),
  addArticleId: z.string().optional(),
  removeArticleId: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = patchCollectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = await getDb();
  const [exists] = await db
    .select()
    .from(collections)
    .where(eq(collections.id, id))
    .limit(1);
  if (!exists) {
    return NextResponse.json(
      { error: "Collection not found" },
      { status: 404 }
    );
  }

  if (parsed.data.name !== undefined || parsed.data.description !== undefined) {
    await db
      .update(collections)
      .set({
        name: parsed.data.name ?? exists.name,
        description:
          parsed.data.description !== undefined
            ? parsed.data.description
            : exists.description,
      })
      .where(eq(collections.id, id));
  }

  if (parsed.data.addArticleId) {
    await db
      .insert(collectionItems)
      .values({
        collectionId: id,
        articleId: parsed.data.addArticleId,
        addedAt: new Date().toISOString(),
      })
      .onConflictDoNothing();
  }

  if (parsed.data.removeArticleId) {
    await db
      .delete(collectionItems)
      .where(
        and(
          eq(collectionItems.collectionId, id),
          eq(collectionItems.articleId, parsed.data.removeArticleId)
        )
      );
  }

  const [updated] = await db
    .select()
    .from(collections)
    .where(eq(collections.id, id))
    .limit(1);

  return NextResponse.json({ collection: updated });
}
