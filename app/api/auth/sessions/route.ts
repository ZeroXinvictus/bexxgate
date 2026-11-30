import { NextRequest } from "next/server";
import { verifySession } from "@/lib/auth/session";
import { loadState } from "@/lib/store/store";
import { maskSession } from "@/lib/auth/password";
import { requireAdmin, adminError } from "@/lib/auth/admin";
import { jsonResponse } from "@/lib/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireAdmin(req);
    const state = await loadState();
    const me = session.sessionId;
    const sessions = state.adminSessions
      .filter((s) => s.expiresAt > Date.now())
      .map((s) => ({ ...maskSession(s), current: s.id === me }))
      .sort((a, b) => b.last_active - a.last_active);
    return jsonResponse({ sessions });
  } catch (err) {
    return adminError(err);
  }
}
