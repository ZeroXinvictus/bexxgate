import { NextRequest } from "next/server";
import { login, logout, logoutAllForUser, sessionCookieForToken, clearSessionCookie } from "@/lib/auth/session";
import { jsonResponse } from "@/lib/api/http";
import { loggerFor } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clientIp(req: NextRequest): number {
  const ip = (req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "0.0.0.0")
    .split(",")[0]
    .trim();
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return 0;
  return (Number(m[1]) << 24) | (Number(m[2]) << 16) | (Number(m[3]) << 8) | Number(m[4]);
}

function ipToKey(ip: number): string {
  const a = (ip >>> 24) & 0xff;
  const b = (ip >>> 16) & 0xff;
  const c = (ip >>> 8) & 0xff;
  const d = ip & 0xff;
  return `${a}.${b}.${c}.${d}`;
}

export async function POST(req: NextRequest) {
  const authLog = loggerFor("auth");
  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(
      { error: { message: "Request body is not valid JSON.", type: "invalid_request_error", code: "invalid_json", param: null } },
      400
    );
  }
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const remember = body?.remember === true;
  if (!username || !password) {
    return jsonResponse(
      {
        error: {
          message: "Both 'username' and 'password' are required.",
          type: "invalid_request_error",
          code: "missing_credentials",
          param: null,
        },
      },
      400
    );
  }
  const ip = clientIp(req);
  const ipKey = ipToKey(ip);
  const result = await login(username, password, ipKey, req.headers.get("user-agent") || "", ip, remember);
  if (!result.ok) {
    return jsonResponse(
      {
        error: {
          message: result.error || "Invalid username or password.",
          type: "authentication_error",
          code: "invalid_credentials",
          param: null,
          lockedUntil: result.lockedUntil,
        },
      },
      401
    );
  }
  return jsonResponse({ ok: true, user: username, role: "admin", sessionId: result.sessionId, remember }, 200, {
    "set-cookie": sessionCookieForToken(result.sessionId!, result.ttlSeconds!),
  });
}

export async function DELETE(req: NextRequest) {
  const session = await (await import("@/lib/auth/session")).verifySession(req.headers.get("cookie"));
  if (session?.sessionId) await logout(session.sessionId);
  return jsonResponse({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  if (!username) {
    return jsonResponse(
      { error: { message: "'username' is required.", type: "invalid_request_error", code: "missing_username", param: null } },
      400
    );
  }
  await logoutAllForUser(username);
  return jsonResponse({ ok: true }, 200);
}
