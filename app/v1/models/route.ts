import { NextRequest } from "next/server";
import { loadState } from "@/lib/store/store";
import { authenticateClient } from "@/lib/auth/client";
import { GatewayHttpError } from "@/lib/gateway/types";
import { jsonResponse, methodNotAllowed, handleOptions } from "@/lib/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = ["GET", "OPTIONS"];

export async function OPTIONS() {
  return handleOptions(ALLOWED);
}

export async function POST() {
  return methodNotAllowed(ALLOWED);
}

export async function GET(req: NextRequest) {
  const state = await loadState();
  try {
    authenticateClient(req, state);
  } catch (err) {
    if (err instanceof GatewayHttpError) return jsonResponse(err.body, err.status);
    return jsonResponse({ error: { message: "Authentication failed.", type: "authentication_error", code: "auth_failed", param: null } }, 401);
  }

  const data: Array<Record<string, any>> = [];
  const seen = new Set<string>();

  for (const mapping of state.modelMap) {
    if (!mapping.enabled) continue;
    const providerNames = mapping.providers
      .map((p) => state.providers.find((x) => x.id === p.providerId)?.name || null)
      .filter(Boolean);
    if (providerNames.length === 0) continue;
    seen.add(mapping.virtualModel);
    data.push({
      id: mapping.virtualModel,
      object: "model",
      created: 0,
      owned_by: "bexxgate",
      bexx_kind: "virtual",
      bexx_providers: providerNames,
      bexx_strategy: mapping.strategy,
    });
  }

  for (const p of state.providers) {
    if (!p.enabled) continue;
    for (const model of p.modelIds) {
      if (seen.has(model)) continue;
      data.push({
        id: model,
        object: "model",
        created: 0,
        owned_by: p.name,
        bexx_kind: "passthrough",
        bexx_providers: [p.name],
      });
    }
  }

  for (const provider of state.mediaProviders) {
 if (!provider.enabled) continue;
 for (const model of provider.models) {
 if (seen.has(model)) continue;
 seen.add(model);
 data.push({
 id: model,
 object: "model",
 created: 0,
 owned_by: provider.name,
 bexx_kind: "media",
 bexx_media: provider.category,
 bexx_providers: [provider.name],
 });
 }
}

 return jsonResponse({ object: "list", data });
}
