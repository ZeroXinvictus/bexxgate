import { NextRequest } from "next/server";
import { loadState } from "@/lib/store/store";
import { jsonResponse } from "@/lib/api/http";
import { loggerFor } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const state = await loadState();
  if (state.admins.length > 0) {
    return jsonResponse(
      { error: { message: "Admin already exists. Use the password endpoint instead.", type: "invalid_request_error", code: "admin_exists", param: null } },
      409
    );
  }
  let body: any;
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const username = typeof body?.username === "string" ? body.username.trim() : process.env.ADMIN_USER || "admin";
  const password = typeof body?.password === "string" ? body.password : process.env.ADMIN_PASSWORD || "";
  if (!password || password.length < 8) {
    return jsonResponse(
      { error: { message: "Password must be at least 8 characters.", type: "invalid_request_error", code: "password_too_short", param: null } },
      400
    );
  }
  const { hashPassword } = await import("@/lib/auth/password");
  const { updateState } = await import("@/lib/store/store");
  const crypto = await import("crypto");
  const { hash, salt } = await hashPassword(password);
  await updateState((s) => {
    s.admins.push({
      id: crypto.randomUUID(),
      username,
      passwordHash: hash,
      salt,
      createdAt: Date.now(),
      lastLoginAt: Date.now(),
    });
  });
  loggerFor("auth").info("setup created first admin", { username });
  return jsonResponse({ ok: true, username });
}

export async function GET(req: NextRequest) {
  const state = await loadState();
  return jsonResponse({ needsSetup: state.admins.length === 0 });
}
