import { NextRequest, NextResponse } from "next/server";
import { verifyCloudflareAccess } from "@/src/lib/cloudflare/access";

export async function GET(req: NextRequest) {
  const result = await verifyCloudflareAccess(req);
  return NextResponse.json(
    {
      isOwner: result.authenticated,
      email: result.email,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
