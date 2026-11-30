import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { encryptSecret } from "@/lib/encrypt";
import { serializeProxyEntry } from "@/lib/api/serialize";
import { ProxyProtocol } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROTOCOLS: ProxyProtocol[] = ["http", "https", "socks5"];

interface Params {
  params: { id: string };
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const existing = state.proxies.find((p) => p.id === params.id);
    if (!existing) return badRequest("Proxy not found.", "not_found");
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }
    const patch: Record<string, unknown> = {};
    if (typeof body.label === "string" && body.label.trim()) patch.label = body.label.trim().slice(0, 80);
    if (typeof body.host === "string" && body.host.trim()) {
      if (!/^[a-zA-Z0-9_.:-]+$/.test(body.host.trim())) return badRequest("Field 'host' is invalid.", "invalid_host");
      patch.host = body.host.trim();
    }
    if (body.port !== undefined) {
      const port = Number(body.port);
      if (!Number.isInteger(port) || port < 1 || port > 65535) return badRequest("Field 'port' is invalid.", "invalid_port");
      patch.port = port;
    }
    if (body.protocol !== undefined) {
      if (!PROTOCOLS.includes(body.protocol)) return badRequest("Field 'protocol' is invalid.", "invalid_protocol");
      patch.protocol = body.protocol;
    }
    if (body.poolId !== undefined) {
      if (!state.proxyPools.some((p) => p.id === body.poolId)) return badRequest("Field 'poolId' is invalid.", "invalid_pool");
      patch.poolId = body.poolId;
    }
    if (typeof body.username === "string" && body.username.trim()) {
      if (typeof body.password !== "string" || !body.password) {
        return badRequest("A new username requires a new password.", "invalid_credentials");
      }
      patch.usernameEnc = encryptSecret(body.username.trim());
      patch.passwordEnc = encryptSecret(body.password);
    }
    if (body.clearAuth === true) {
      patch.usernameEnc = undefined;
      patch.passwordEnc = undefined;
    }
    if (typeof body.enabled === "boolean") {
      patch.enabled = body.enabled;
      if (body.enabled) patch.cooldownUntil = 0;
    }
    if (body.resetCooldown === true) patch.cooldownUntil = 0;

    await updateState((s) => {
      const entry = s.proxies.find((p) => p.id === params.id);
      if (entry) Object.assign(entry, patch);
    });
    const fresh = (await loadState()).proxies.find((p) => p.id === params.id)!;
    return ok({ data: serializeProxyEntry(fresh) });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.proxies.some((p) => p.id === params.id)) return badRequest("Proxy not found.", "not_found");
    await updateState((s) => {
      s.proxies = s.proxies.filter((p) => p.id !== params.id);
    });
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}
