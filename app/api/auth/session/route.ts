import { NextRequest } from "next/server";
import { verifySession } from "@/lib/auth/session";
import { jsonResponse } from "@/lib/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await verifySession(req.headers.get("cookie") || undefined);
  if (!session) {
    return jsonResponse(
      { error: { message: "No active session.", type: "authentication_error", code: "no_session", param: null } },
      401
    );
  }
  return jsonResponse({
    authenticated: true,
    user: session.user,
    role: session.role,
    sessionId: session.sessionId,
  });
}
