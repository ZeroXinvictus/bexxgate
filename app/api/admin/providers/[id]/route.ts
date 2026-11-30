import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { encryptSecret } from "@/lib/encrypt";
import { serializeProvider } from "@/lib/api/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const provider = state.providers.find((p) => p.id === params.id);
    if (!provider) return badRequest("Provider not found.", "not_found");
    return ok({ data: serializeProvider(provider) });
  } catch (err) {
    return adminError(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const existing = state.providers.find((p) => p.id === params.id);
    if (!existing) return badRequest("Provider not found.", "not_found");

    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }

    const patch: Record<string, any> = {};
    if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
    if (typeof body.baseUrl === "string" && body.baseUrl.trim()) {
      if (!/^https?:\/\/[^\s]+$/i.test(body.baseUrl.trim()))
        return badRequest("Field 'baseUrl' must be an http(s) URL.", "invalid_base_url");
      patch.baseUrl = body.baseUrl.trim().replace(/\/+$/, "");
    }
    if (typeof body.apiKey === "string" && body.apiKey.trim()) patch.apiKeyEnc = encryptSecret(body.apiKey.trim());
    if (Array.isArray(body.modelIds)) {
      const ids = body.modelIds.filter((m: unknown) => typeof m === "string" && m.trim()).map((m: string) => m.trim());
      if (ids.length === 0) return badRequest("Field 'modelIds' must contain at least one model id.", "missing_models");
      patch.modelIds = ids;
    }
    if (body.headers && typeof body.headers === "object" && !Array.isArray(body.headers)) {
      patch.headers = Object.fromEntries(
        Object.entries(body.headers).filter(([k, v]) => k.trim() && typeof v === "string")
      );
    }
    if (typeof body.enabled === "boolean") {
      patch.enabled = body.enabled;
      if (body.enabled) patch.cooldownUntil = 0;
    }
    if (body.resetCooldown === true) patch.cooldownUntil = 0;
 if (body.proxyMode !== undefined) {
 if (!["inherit", "pool", "direct"].includes(body.proxyMode)) {
 return badRequest("Field 'proxyMode' must be inherit, pool, or direct.", "invalid_proxy_mode");
 }
 patch.proxyMode = body.proxyMode;
 if (body.proxyMode === "pool") {
 const poolId = typeof body.proxyPoolId === "string" ? body.proxyPoolId : existing.proxyPoolId;
 if (!poolId || !state.proxyPools.some((x) => x.id === poolId)) {
 return badRequest("Field 'proxyPoolId' must reference an existing pool.", "invalid_pool");
 }
 patch.proxyPoolId = poolId;
 }
 if (body.proxyMode !== "pool") patch.proxyPoolId = undefined;
 }

    await updateState((state) => {
      const p = state.providers.find((x) => x.id === params.id);
      if (p) Object.assign(p, patch);
    });

    const fresh = (await loadState()).providers.find((p) => p.id === params.id)!;
    return ok({ data: serializeProvider(fresh) });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.providers.some((p) => p.id === params.id))
      return badRequest("Provider not found.", "not_found");

    await updateState((state) => {
      state.providers = state.providers.filter((p) => p.id !== params.id);
      for (const combo of state.modelMap) {
        combo.providers = combo.providers.filter((pp) => pp.providerId !== params.id);
      }
      state.modelMap = state.modelMap.filter((c) => c.providers.length > 0);
    });

    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}
