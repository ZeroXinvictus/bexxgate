import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok } from "@/lib/auth/admin";
import { loadState } from "@/lib/store/store";
import { computeStats } from "@/lib/stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const url = new URL(req.url);
    const hoursParam = Number(url.searchParams.get("hours") || 24);
    const hours = [1, 6, 24, 72, 168].includes(hoursParam) ? hoursParam : 24;
    const stats = computeStats(state, hours);
    return ok({
      data: stats,
      fleet: {
        providers: state.providers.length,
        enabledProviders: state.providers.filter((p) => p.enabled).length,
        cooling: state.providers.filter((p) => p.cooldownUntil > Date.now()).length,
        combos: state.modelMap.filter((m) => m.enabled).length,
        keys: state.apiKeys.filter((k) => !k.revoked).length,
        totalKeys: state.apiKeys.length,
      },
    });
  } catch (err) {
    return adminError(err);
  }
}
