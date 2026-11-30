import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok } from "@/lib/auth/admin";
import { loadState } from "@/lib/store/store";
import { filterLogs } from "@/lib/stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const url = new URL(req.url);
    const params = url.searchParams;

    const result = filterLogs(state.logs, {
      limit: Number(params.get("limit") || 50),
      offset: Number(params.get("offset") || 0),
      model: params.get("model") || undefined,
      providerId: params.get("providerId") || undefined,
      apiKeyId: params.get("apiKeyId") || undefined,
      status: params.get("status") || undefined,
      q: params.get("q") || undefined,
      since: params.get("since") ? Number(params.get("since")) : undefined,
    });

    return ok({ data: result.data, total: result.total });
  } catch (err) {
    return adminError(err);
  }
}
