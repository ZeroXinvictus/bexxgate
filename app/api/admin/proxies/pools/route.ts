import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { serializeProxyPool } from "@/lib/api/serialize";
import { ProxyPool } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STRATEGIES: ProxyPool["strategy"][] = ["round-robin", "random", "least-latency", "sticky"];

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const now = Date.now();
    const data = state.proxyPools.map((pool) => {
      const entries = state.proxies.filter((p) => p.poolId === pool.id);
      return serializeProxyPool(pool, entries.length, entries.filter((p) => p.enabled && p.cooldownUntil <= now).length);
    });
    return ok({ data });
  } catch (err) {
    return adminError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req);
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return badRequest("Field 'name' is required.", "missing_name");
    const strategy = (body.strategy || "round-robin") as ProxyPool["strategy"];
    if (!STRATEGIES.includes(strategy)) {
      return badRequest("Field 'strategy' must be round-robin, random, least-latency, or sticky.", "invalid_strategy");
    }
    const state = await loadState();
    if (state.proxyPools.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return badRequest("A pool with that name already exists.", "duplicate_name");
    }
    const pool: ProxyPool = {
      id: crypto.randomUUID(),
      name: name.slice(0, 80),
      strategy,
      enabled: body.enabled === undefined ? true : Boolean(body.enabled),
      cursor: 0,
      createdAt: Date.now(),
    };
    await updateState((s) => {
      s.proxyPools.push(pool);
    });
    return ok({ data: serializeProxyPool(pool, 0, 0) });
  } catch (err) {
    return adminError(err);
  }
}
