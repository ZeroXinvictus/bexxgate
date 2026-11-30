import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState } from "@/lib/store/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const log = state.logs.find((l) => l.id === params.id);
    if (!log) return badRequest("Log entry not found.", "not_found");
    const key = state.apiKeys.find((k) => k.id === log.apiKeyId);
    return ok({
      data: {
        ...log,
        clientKeyName: key?.name || null,
      },
    });
  } catch (err) {
    return adminError(err);
  }
}
