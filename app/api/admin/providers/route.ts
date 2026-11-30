import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { encryptSecret } from "@/lib/encrypt";
import { serializeProvider } from "@/lib/api/serialize";
import { ProviderAccount, ProviderType } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_BASE: Record<ProviderType, string> = {
  openai: "https://api.openai.com",
  anthropic: "https://api.anthropic.com",
  gemini: "https://generativelanguage.googleapis.com",
  custom: "",
};

const TYPES: ProviderType[] = ["openai", "anthropic", "gemini", "custom"];

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    return ok({ data: state.providers.map(serializeProvider) });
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
    const type = body?.type as ProviderType;
    const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
    const modelIds = Array.isArray(body?.modelIds)
      ? body.modelIds.filter((m: unknown) => typeof m === "string" && m.trim()).map((m: string) => m.trim())
      : [];
    const headers =
      body?.headers && typeof body.headers === "object" && !Array.isArray(body.headers)
        ? (Object.fromEntries(
            Object.entries(body.headers).filter(
              ([k, v]) => typeof k === "string" && typeof v === "string" && k.trim()
            )
          ) as Record<string, string>)
        : ({} as Record<string, string>);
    const enabled = body?.enabled === undefined ? true : Boolean(body.enabled);

    if (!name) return badRequest("Field 'name' is required.", "missing_name");
    if (!TYPES.includes(type)) return badRequest("Field 'type' must be one of openai, anthropic, gemini, custom.", "invalid_type");
    if (!apiKey) return badRequest("Field 'apiKey' is required.", "missing_api_key");
    if (modelIds.length === 0) return badRequest("Field 'modelIds' must contain at least one model id.", "missing_models");

    const baseUrlInput = typeof body?.baseUrl === "string" ? body.baseUrl.trim() : "";
    const baseUrl = baseUrlInput || DEFAULT_BASE[type];
    if (!baseUrl) return badRequest("Field 'baseUrl' is required for a custom provider.", "missing_base_url");
    if (!/^https?:\/\/[^\s]+$/i.test(baseUrl)) return badRequest("Field 'baseUrl' must be an http(s) URL.", "invalid_base_url");

    const provider: ProviderAccount = {
      id: crypto.randomUUID(),
      name,
      type,
      baseUrl: baseUrl.replace(/\/+$/, ""),
      apiKeyEnc: encryptSecret(apiKey),
      headers,
      modelIds,
      models: {},
      enabled,
      cooldownUntil: 0,
      roundRobinIndex: 0,
      leastUsed: 0,
      lastUsedAt: 0,
      createdAt: Date.now(),
    };

    const duplicate = (await loadState()).providers.some(
      (p) => p.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) return badRequest("A provider with that name already exists.", "duplicate_name");

    await updateState((state) => {
      state.providers.push(provider);
    });

    return ok({ data: serializeProvider(provider) });
  } catch (err) {
    return adminError(err);
  }
}
