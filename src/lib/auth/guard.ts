import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Verifies private API access when `ADMIN_SECRET` is configured.
 * If `ADMIN_SECRET` is not set (local single-user dev), allows access.
 */
export async function requirePrivateAccess(
  req: NextRequest
): Promise<NextResponse | null> {
  let adminSecret: string | undefined = process.env.ADMIN_SECRET;
  if (!adminSecret) {
    try {
      const ctx = await getCloudflareContext({ async: true });
      adminSecret = (ctx.env as { ADMIN_SECRET?: string })?.ADMIN_SECRET;
    } catch {
      // Not in Cloudflare runtime (e.g. unit test or local Next dev)
    }
  }

  if (!adminSecret) {
    return null;
  }

  const authHeader = req.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;
  const cookieToken = req.cookies.get("ei_admin_session")?.value ?? null;

  if (bearerToken === adminSecret || cookieToken === adminSecret) {
    return null;
  }

  return NextResponse.json(
    { error: "Unauthorized: private endpoint requires authentication" },
    { status: 401 }
  );
}
