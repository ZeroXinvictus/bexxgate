import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { encryptSecret } from "@/lib/encrypt";
import { serializeMediaProvider } from "@/lib/api/serialize";
import { MediaCategory, MediaProvider, MediaProviderType } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CATEGORIES: MediaCategory[] = ["image", "tts", "stt", "embeddings", "video"];
const TYPES: MediaProviderType[] = ["openai", "gemini", "elevenlabs", "stability", "custom"];
const DEFAULT_BASE: Record<MediaProviderType, string> = {
  openai: "https://api.openai.com",
  gemini: "https://generativelanguage.googleapis.com",
  elevenlabs: "https://api.elevenlabs.io",
  stability: "https://api.stability.ai",
  custom: "",
};

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    return ok({ data: state.mediaProviders.map(serializeMediaProvider) });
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
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const category = body?.category as MediaCategory;
    const type = body?.type as MediaProviderType;
    const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
    const models = Array.isArray(body?.models)
      ? body.models.filter((m: unknown) => typeof m === "string" && m.trim()).map((m: string) => m.trim())
      : [];
    const headers =
      body?.headers && typeof body.headers === "object" && !Array.isArray(body.headers)
        ? (Object.fromEntries(
            Object.entries(body.headers).filter(
              ([k, v]) => typeof k === "string" && typeof v === "string" && k.trim()
            )
          ) as Record<string, string>)
        : {};

    if (!name) return badRequest("Field 'name' is required.", "missing_name");
    if (!CATEGORIES.includes(category)) {
      return badRequest("Field 'category' must be image, tts, stt, embeddings, or video.", "invalid_category");
    }
    if (!TYPES.includes(type)) {
      return badRequest("Field 'type' must be openai, gemini, elevenlabs, stability, or custom.", "invalid_type");
    }
    if (!apiKey) return badRequest("Field 'apiKey' is required.", "missing_api_key");
    if (models.length === 0) return badRequest("Field 'models' must contain at least one model id.", "missing_models");

    const baseInput = typeof body?.baseUrl === "string" ? body.baseUrl.trim() : "";
    const baseUrl = baseInput || DEFAULT_BASE[type];
    if (!baseUrl) return badRequest("Field 'baseUrl' is required for a custom provider.", "missing_base_url");
    if (!/^https?:\/\/[^\s]+$/i.test(baseUrl)) return badRequest("Field 'baseUrl' must be an http(s) URL.", "invalid_base_url");

    const state = await loadState();
    if (state.mediaProviders.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return badRequest("A media provider with that name already exists.", "duplicate_name");
    }
    const proxyMode = ["inherit", "pool", "direct"].includes(body?.proxyMode) ? body.proxyMode : "inherit";
    if (proxyMode === "pool") {
      if (typeof body?.proxyPoolId !== "string" || !state.proxyPools.some((p) => p.id === body.proxyPoolId)) {
        return badRequest("Field 'proxyPoolId' must reference an existing pool.", "invalid_pool");
      }
    }

    const provider: MediaProvider = {
      id: crypto.randomUUID(),
      name: name.slice(0, 80),
      category,
      type,
      baseUrl: baseUrl.replace(/\/+$/, ""),
      apiKeyEnc: encryptSecret(apiKey),
      headers,
      models: [...new Set(models as string[])].slice(0, 60),
      enabled: body?.enabled === undefined ? true : Boolean(body.enabled),
      createdAt: Date.now(),
      proxyMode,
      proxyPoolId: proxyMode === "pool" ? body.proxyPoolId : undefined,
    };

    await updateState((s) => {
      s.mediaProviders.push(provider);
    });
    return ok({ data: serializeMediaProvider(provider) });
  } catch (err) {
    return adminError(err);
  }
}
