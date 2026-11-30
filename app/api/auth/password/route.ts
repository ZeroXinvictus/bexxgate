import { NextRequest } from "next/server";
import { verifySession, changePassword } from "@/lib/auth/session";
import { jsonResponse } from "@/lib/api/http";
import { loggerFor } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await verifySession(req.headers.get("cookie") || undefined);
  if (!session) {
    return jsonResponse(
      { error: { message: "Sign in first.", type: "authentication_error", code: "unauthenticated", param: null } },
      401
    );
  }
  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(
      { error: { message: "Request body is not valid JSON.", type: "invalid_request_error", code: "invalid_json", param: null } },
      400
    );
  }
  const current = typeof body?.current === "string" ? body.current : "";
  const next = typeof body?.next === "string" ? body.next : "";
  if (!current || !next) {
    return jsonResponse(
      { error: { message: "Both 'current' and 'next' are required.", type: "invalid_request_error", code: "missing_fields", param: null } },
      400
    );
  }
  if (next.length < 8) {
    return jsonResponse(
      { error: { message: "New password must be at least 8 characters.", type: "invalid_request_error", code: "password_too_short", param: null } },
      400
    );
  }
  const result = await changePassword(session.user, current, next, session.sessionId);
  if (!result.ok) {
    loggerFor("auth").warn("password change failed", { user: session.user, reason: result.error });
    return jsonResponse(
      { error: { message: result.error, type: "invalid_request_error", code: "password_change_failed", param: null } },
      400
    );
  }
  return jsonResponse({ ok: true, message: "Password changed. Other sessions were revoked." });
}
