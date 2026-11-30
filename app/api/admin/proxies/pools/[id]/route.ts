import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { serializeProxyPool } from "@/lib/api/serialize";
import { ProxyPool } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STRATEGIES: ProxyPool["strategy"][] = ["round-robin", "random", "least-latency", "sticky"];

interface Params {
  params: { id: string };
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const existing = state.proxyPools.find((p) => p.id === params.id);
    if (!existing) return badRequest("Pool not found.", "not_found");
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }
    const patch: Partial<ProxyPool> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      const name = body.name.trim();
      if (state.proxyPools.some((p) => p.id !== params.id && p.name.toLowerCase() === name.toLowerCase())) {
        return badRequest("A pool with that name already exists.", "duplicate_name");
      }
      patch.name = name.slice(0, 80);
    }
    if (body.strategy !== undefined) {
      if (!STRATEGIES.includes(body.strategy)) return badRequest("Field 'strategy' is invalid.", "invalid_strategy");
      patch.strategy = body.strategy;
    }
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;

    await updateState((s) => {
      const pool = s.proxyPools.find((p) => p.id === params.id);
      if (pool) Object.assign(pool, patch);
    });
    const fresh = (await loadState()).proxyPools.find((p) => p.id === params.id)!;
    const entries = (await loadState()).proxies.filter((p) => p.poolId === params.id);
    return ok({
      data: serializeProxyPool(fresh, entries.length, entries.filter((p) => p.enabled && p.cooldownUntil <= Date.now()).length),
    });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.proxyPools.some((p) => p.id === params.id)) return badRequest("Pool not found.", "not_found");
    await updateState((s) => {
      s.proxyPools = s.proxyPools.filter((p) => p.id !== params.id);
      s.proxies = s.proxies.filter((p) => p.poolId !== params.id);
      s.proxyAssignments = s.proxyAssignments.map((a) =>
        a.poolId === params.id ? { ...a, poolId: null, mode: "direct" as const } : a
      );
      for (const key of s.apiKeys) {
        if (key.proxyPoolId === params.id) {
          key.proxyPoolId = undefined;
          key.proxyMode = "inherit";
        }
      }
      for (const provider of s.providers) {
        if (provider.proxyPoolId === params.id) {
          provider.proxyPoolId = undefined;
          provider.proxyMode = "inherit";
        }
      }
      for (const provider of s.mediaProviders) {
        if (provider.proxyPoolId === params.id) {
          provider.proxyPoolId = undefined;
          provider.proxyMode = "inherit";
        }
      }
    });
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}
