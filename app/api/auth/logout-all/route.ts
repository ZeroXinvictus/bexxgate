import { NextRequest } from "next/server";
import { verifySession, logoutAllForUser, clearSessionCookie } from "@/lib/auth/session";
import { jsonResponse } from "@/lib/api/http";
import { loggerFor } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await verifySession(req.headers.get("cookie") || undefined);
  if (session?.user) {
    await logoutAllForUser(session.user);
  }
  loggerFor("auth").info("auth logout-all", { user: session?.user || "anonymous" });
  return jsonResponse({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
}
