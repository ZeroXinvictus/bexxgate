import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { serializeKey } from "@/lib/api/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    await loadState();
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }

    const patch: Record<string, any> = {};
    if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
    if (typeof body.revoked === "boolean") patch.revoked = body.revoked;
    if (body.requestsLimit !== undefined) patch.requestsLimit = clampInt(body.requestsLimit);
    if (body.tokensLimit !== undefined) patch.tokensLimit = clampInt(body.tokensLimit);
    if (body.budgetLimitUsd !== undefined) patch.budgetLimitUsd = clampFloat(body.budgetLimitUsd);
    if (body.rpm !== undefined) patch.rpm = clampInt(body.rpm);
    if (body.resetUsage === true) {
      patch.requestsUsed = 0;
      patch.tokensUsed = 0;
      patch.budgetUsed = 0;
      patch.rpmWindow = {};
    }
    if (Array.isArray(body.allowedModels)) {
      patch.allowedModels = body.allowedModels
        .filter((m: unknown) => typeof m === "string" && m.trim())
        .map((m: string) => m.trim());
    }

    await updateState((state) => {
      const key = state.apiKeys.find((k) => k.id === params.id);
      if (key) Object.assign(key, patch);
    });

    const fresh = (await loadState()).apiKeys.find((k) => k.id === params.id);
    if (!fresh) return badRequest("API key not found.", "not_found");
    return ok({ data: serializeKey(fresh) });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.apiKeys.some((k) => k.id === params.id))
      return badRequest("API key not found.", "not_found");
    await updateState((state) => {
      state.apiKeys = state.apiKeys.filter((k) => k.id !== params.id);
    });
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}

function clampInt(v: any): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

function clampFloat(v: any): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}
