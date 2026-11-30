import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { ProviderPriority } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const combo = state.modelMap.find((m) => m.virtualModel === params.id);
    if (!combo) return badRequest("Combo not found.", "not_found");
    return ok({ data: combo });
  } catch (err) {
    return adminError(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const existing = state.modelMap.find((m) => m.virtualModel === params.id);
    if (!existing) return badRequest("Combo not found.", "not_found");

    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }

    const patch: Record<string, any> = {};
    if (Array.isArray(body.providers)) {
      const out: ProviderPriority[] = [];
      for (const item of body.providers) {
        if (!item || typeof item !== "object") return badRequest("Each provider entry must be an object.", "invalid_providers");
        const providerId = typeof item.providerId === "string" ? item.providerId : "";
        if (!providerId || !state.providers.some((p) => p.id === providerId))
          return badRequest(`Provider '${providerId}' does not exist.`, "invalid_providers");
        out.push({
          providerId,
          modelIds: Array.isArray(item.modelIds)
            ? item.modelIds.filter((m: unknown) => typeof m === "string" && m.trim()).map((m: string) => m.trim())
            : [],
          weight: typeof item.weight === "number" && Number.isFinite(item.weight) ? item.weight : 0,
        });
      }
      if (out.length === 0) return badRequest("Field 'providers' must not be empty.", "invalid_providers");
      patch.providers = out;
    }
    if (["priority", "round-robin", "least-used"].includes(body.strategy)) patch.strategy = body.strategy;
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;

    await updateState((state) => {
      const combo = state.modelMap.find((m) => m.virtualModel === params.id);
      if (combo) Object.assign(combo, patch);
    });

    const fresh = (await loadState()).modelMap.find((m) => m.virtualModel === params.id)!;
    return ok({ data: fresh });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.modelMap.some((m) => m.virtualModel === params.id))
      return badRequest("Combo not found.", "not_found");
    await updateState((state) => {
      state.modelMap = state.modelMap.filter((m) => m.virtualModel !== params.id);
    });
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}
