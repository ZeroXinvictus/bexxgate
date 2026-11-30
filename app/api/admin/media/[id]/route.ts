import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { encryptSecret } from "@/lib/encrypt";
import { serializeMediaProvider } from "@/lib/api/serialize";
import { MediaCategory, MediaProviderType } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CATEGORIES: MediaCategory[] = ["image", "tts", "stt", "embeddings", "video"];
const TYPES: MediaProviderType[] = ["openai", "gemini", "elevenlabs", "stability", "custom"];

interface Params {
  params: { id: string };
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const existing = state.mediaProviders.find((p) => p.id === params.id);
    if (!existing) return badRequest("Media provider not found.", "not_found");
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }
    const patch: Record<string, any> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      const name = body.name.trim();
      if (state.mediaProviders.some((p) => p.id !== params.id && p.name.toLowerCase() === name.toLowerCase())) {
        return badRequest("A media provider with that name already exists.", "duplicate_name");
      }
      patch.name = name.slice(0, 80);
    }
    if (body.category !== undefined) {
      if (!CATEGORIES.includes(body.category)) return badRequest("Field 'category' is invalid.", "invalid_category");
      patch.category = body.category;
    }
    if (body.type !== undefined) {
      if (!TYPES.includes(body.type)) return badRequest("Field 'type' is invalid.", "invalid_type");
      patch.type = body.type;
    }
    if (typeof body.baseUrl === "string" && body.baseUrl.trim()) {
      if (!/^https?:\/\/[^\s]+$/i.test(body.baseUrl.trim())) return badRequest("Field 'baseUrl' is invalid.", "invalid_base_url");
      patch.baseUrl = body.baseUrl.trim().replace(/\/+$/, "");
    }
    if (typeof body.apiKey === "string" && body.apiKey.trim()) patch.apiKeyEnc = encryptSecret(body.apiKey.trim());
    if (Array.isArray(body.models)) {
      const models = body.models.filter((m: unknown) => typeof m === "string" && m.trim()).map((m: string) => m.trim());
      if (models.length === 0) return badRequest("Field 'models' must contain at least one model id.", "missing_models");
      patch.models = [...new Set(models)].slice(0, 60);
    }
    if (body.headers && typeof body.headers === "object" && !Array.isArray(body.headers)) {
      patch.headers = Object.fromEntries(Object.entries(body.headers).filter(([k, v]) => k.trim() && typeof v === "string"));
    }
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
    if (body.proxyMode !== undefined) {
      if (!["inherit", "pool", "direct"].includes(body.proxyMode)) {
        return badRequest("Field 'proxyMode' must be inherit, pool, or direct.", "invalid_proxy_mode");
      }
      patch.proxyMode = body.proxyMode;
      if (body.proxyMode === "pool") {
        const poolId = typeof body.proxyPoolId === "string" ? body.proxyPoolId : existing.proxyPoolId;
        if (!poolId || !state.proxyPools.some((p) => p.id === poolId)) {
          return badRequest("Field 'proxyPoolId' must reference an existing pool.", "invalid_pool");
        }
        patch.proxyPoolId = poolId;
      }
      if (body.proxyMode === "inherit" || body.proxyMode === "direct") patch.proxyPoolId = undefined;
    }

    await updateState((s) => {
      const provider = s.mediaProviders.find((p) => p.id === params.id);
      if (provider) Object.assign(provider, patch);
    });
    const fresh = (await loadState()).mediaProviders.find((p) => p.id === params.id)!;
    return ok({ data: serializeMediaProvider(fresh) });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.mediaProviders.some((p) => p.id === params.id)) return badRequest("Media provider not found.", "not_found");
    await updateState((s) => {
      s.mediaProviders = s.mediaProviders.filter((p) => p.id !== params.id);
    });
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}
