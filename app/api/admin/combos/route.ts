import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { ModelMapping, ProviderPriority } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STRATEGIES: ModelMapping["strategy"][] = ["priority", "round-robin", "least-used"];

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const withNames = state.modelMap.map((m) => ({
      ...m,
      providers: m.providers.map((p) => {
        const provider = state.providers.find((x) => x.id === p.providerId);
        return {
          ...p,
          providerName: provider?.name || "deleted provider",
          providerEnabled: provider?.enabled ?? false,
          providerType: provider?.type || "unknown",
        };
      }),
    }));
    return ok({ data: withNames });
  } catch (err) {
    return adminError(err);
  }
}

function parseProviders(raw: any, state: any): ProviderPriority[] | string {
  if (!Array.isArray(raw) || raw.length === 0) return "Field 'providers' must be a non-empty array.";
  const out: ProviderPriority[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return "Each provider entry must be an object.";
    const providerId = typeof item.providerId === "string" ? item.providerId : "";
    if (!providerId) return "Each provider entry needs a 'providerId'.";
    if (!state.providers.some((p: any) => p.id === providerId))
      return `Provider '${providerId}' does not exist.`;
    const modelIds = Array.isArray(item.modelIds)
      ? item.modelIds.filter((m: unknown) => typeof m === "string" && m.trim()).map((m: string) => m.trim())
      : [];
    const weight = typeof item.weight === "number" && Number.isFinite(item.weight) ? item.weight : 0;
    out.push({ providerId, modelIds, weight });
  }
  return out;
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }

    const virtualModel = typeof body?.virtualModel === "string" ? body.virtualModel.trim() : "";
    if (!virtualModel) return badRequest("Field 'virtualModel' is required.", "missing_virtual_model");
    if (!/^[A-Za-z0-9._:\/-]{1,120}$/.test(virtualModel))
      return badRequest("Field 'virtualModel' may only contain letters, digits, dot, colon, slash, dash, underscore.", "invalid_virtual_model");
    if (state.modelMap.some((m) => m.virtualModel === virtualModel))
      return badRequest("A combo with that virtual model already exists.", "duplicate_combo");

    const providers = parseProviders(body.providers, state);
    if (typeof providers === "string") return badRequest(providers, "invalid_providers");

    const strategy: ModelMapping["strategy"] = STRATEGIES.includes(body.strategy)
      ? body.strategy
      : "priority";

    const mapping: ModelMapping = {
      virtualModel,
      providers,
      strategy,
      enabled: body.enabled === undefined ? true : Boolean(body.enabled),
    };

    await updateState((state) => {
      state.modelMap.push(mapping);
    });

    return ok({ data: mapping });
  } catch (err) {
    return adminError(err);
  }
}
