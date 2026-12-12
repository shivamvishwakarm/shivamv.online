import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { updateSource, updateSourceSchema } from "@/src/lib/sources/registry";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = updateSourceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid source update", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = await getDb();
  const updated = await updateSource(db, id, parsed.data);
  if (!updated) {
    return NextResponse.json({ error: "Source not found" }, { status: 404 });
  }
  return NextResponse.json({ source: updated });
}
