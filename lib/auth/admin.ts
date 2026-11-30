import { NextRequest } from "next/server";
import { verifySession, SessionClaims, logout } from "./session";
import { jsonResponse } from "../api/http";


export class AdminAuthError extends Error {
  status = 401;
  body = {
    error: {
      message: "Admin session is missing or expired. Sign in again.",
      type: "authentication_error",
      code: "admin_unauthenticated",
      param: null,
    },
  };
}

export async function requireAdmin(req: NextRequest): Promise<SessionClaims> {
  const session = await verifySession(req.headers.get("cookie") || undefined);
  if (!session) throw new AdminAuthError();
  return session;
}

export function adminError(err: unknown): Response {
  if (err instanceof AdminAuthError) return jsonResponse(err.body, err.status);
  const message = (err as any)?.message || "Unexpected admin API failure.";
  return jsonResponse(
    { error: { message, type: "server_error", code: "internal_error", param: null } },
    500
  );
}

export function badRequest(message: string, code = "invalid_request"): Response {
  return jsonResponse(
    { error: { message, type: "invalid_request_error", code, param: null } },
    400
  );
}

export function ok(data: unknown): Response {
  return jsonResponse(data, 200);
}

export async function logoutForSession(req: NextRequest): Promise<void> {
  const session = await verifySession(req.headers.get("cookie") || undefined);
  if (session?.sessionId) await logout(session.sessionId);
}
