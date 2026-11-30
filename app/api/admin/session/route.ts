import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState } from "@/lib/store/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireAdmin(req);
    await loadState();
    return ok({ authenticated: true, user: session.user, role: session.role });
  } catch (err) {
    return adminError(err);
  }
}

export async function POST(req: NextRequest) {
  return badRequest("Use GET for session inspection.", "method_not_allowed");
}
