import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { encryptSecret } from "@/lib/encrypt";
import { serializeProxyEntry, serializeProxyPool } from "@/lib/api/serialize";
import { ProxyEntry, ProxyProtocol } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROTOCOLS: ProxyProtocol[] = ["http", "https", "socks5"];

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const now = Date.now();
    const pools = state.proxyPools.map((pool) => {
      const entries = state.proxies.filter((p) => p.poolId === pool.id);
      const usable = entries.filter((p) => p.enabled && p.cooldownUntil <= now).length;
      return serializeProxyPool(pool, entries.length, usable);
    });
    return ok({
      data: {
        pools,
        proxies: state.proxies.map(serializeProxyEntry),
        assignments: state.proxyAssignments,
      },
    });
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
    const state = await loadState();
    const poolId = typeof body.poolId === "string" ? body.poolId : "";
    if (!state.proxyPools.some((p) => p.id === poolId)) {
      return badRequest("Field 'poolId' must reference an existing proxy pool.", "invalid_pool");
    }
    const protocol = body.protocol as ProxyProtocol;
    if (!PROTOCOLS.includes(protocol)) {
      return badRequest("Field 'protocol' must be http, https, or socks5.", "invalid_protocol");
    }
    const host = typeof body.host === "string" ? body.host.trim() : "";
    if (!host || !/^[a-zA-Z0-9_.:-]+$/.test(host)) {
      return badRequest("Field 'host' must be a hostname or IP address.", "invalid_host");
    }
    const port = Number(body.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return badRequest("Field 'port' must be an integer between 1 and 65535.", "invalid_port");
    }
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if ((username && !password) || (!username && password)) {
      return badRequest("Provide both 'username' and 'password', or neither.", "invalid_credentials");
    }
    const duplicate = state.proxies.some(
      (p) => p.host === host && p.port === port && p.protocol === protocol && p.poolId === poolId
    );
    if (duplicate) return badRequest("That proxy already exists in this pool.", "duplicate_proxy");

    const entry: ProxyEntry = {
      id: crypto.randomUUID(),
      poolId,
      label: typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 80) : `${host}:${port}`,
      protocol,
      host,
      port,
      usernameEnc: username ? encryptSecret(username) : undefined,
      passwordEnc: username ? encryptSecret(password) : undefined,
      enabled: body.enabled === undefined ? true : Boolean(body.enabled),
      cooldownUntil: 0,
      requests: 0,
      success: 0,
      failed: 0,
      lastUsedAt: 0,
      createdAt: Date.now(),
    };
    await updateState((s) => {
      s.proxies.push(entry);
    });
    return ok({ data: serializeProxyEntry(entry) });
  } catch (err) {
    return adminError(err);
  }
}
