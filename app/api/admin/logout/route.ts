import { NextRequest } from "next/server";
import { verifySession, logout, logoutAllForUser, clearSessionCookie } from "@/lib/auth/session";
import { jsonResponse } from "@/lib/api/http";
import { loggerFor } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const authLog = loggerFor("auth");
  const session = await verifySession(req.headers.get("cookie") || undefined);
  if (session?.sessionId) {
    await logout(session.sessionId);
  }
  authLog.info("logout", { user: session?.user || "anonymous" });
  return jsonResponse(
    { ok: true },
    200,
    { "set-cookie": clearSessionCookie() }
  );
}

export async function GET() {
  return jsonResponse(
    { error: { message: "Use POST to sign out.", type: "invalid_request_error", code: "method_not_allowed", param: null } },
    405,
    { allow: "POST" }
  );
}

export async function DELETE(req: NextRequest) {
  const session = await verifySession(req.headers.get("cookie") || undefined);
  if (session?.user) await logoutAllForUser(session.user);
  return jsonResponse(
    { ok: true },
    200,
    { "set-cookie": clearSessionCookie() }
  );
}
