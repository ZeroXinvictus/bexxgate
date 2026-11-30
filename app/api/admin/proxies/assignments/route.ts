import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Scope = "global" | "provider" | "key";

export async function PUT(req: NextRequest) {
  try {
    await requireAdmin(req);
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }
    const scope = body.scope as Scope;
    if (!["global", "provider", "key"].includes(scope)) {
      return badRequest("Field 'scope' must be global, provider, or key.", "invalid_scope");
    }
    const mode = body.mode === "direct" ? "direct" : "pool";
    const poolId = typeof body.poolId === "string" && body.poolId ? body.poolId : null;
    const state = await loadState();
    if (mode === "pool" && (!poolId || !state.proxyPools.some((p) => p.id === poolId))) {
      return badRequest("Field 'poolId' must reference an existing proxy pool.", "invalid_pool");
    }
    const targetId = scope === "global" ? "" : typeof body.targetId === "string" ? body.targetId : "";
    if (scope !== "global" && !targetId) {
      return badRequest("Field 'targetId' is required for provider and key scopes.", "missing_target");
    }
    if (scope === "provider" && !state.providers.some((p) => p.id === targetId) && !state.mediaProviders.some((p) => p.id === targetId)) {
      return badRequest("Provider not found.", "not_found");
    }
    if (scope === "key" && !state.apiKeys.some((k) => k.id === targetId)) {
      return badRequest("API key not found.", "not_found");
    }

    await updateState((s) => {
      const existing = s.proxyAssignments.find((a) => a.scope === scope && (a.targetId || "") === targetId);
      if (existing) {
        existing.poolId = poolId;
        existing.mode = mode;
      } else {
        s.proxyAssignments.push({
          id: crypto.randomUUID(),
          scope,
          targetId: targetId || undefined,
          poolId,
          mode,
        });
      }
      if (scope === "provider") {
        const provider = s.providers.find((p) => p.id === targetId);
        if (provider) {
          provider.proxyMode = mode === "direct" ? "direct" : "pool";
          provider.proxyPoolId = poolId || undefined;
        }
        const media = s.mediaProviders.find((p) => p.id === targetId);
        if (media) {
          media.proxyMode = mode === "direct" ? "direct" : "pool";
          media.proxyPoolId = poolId || undefined;
        }
      }
      if (scope === "key") {
        const key = s.apiKeys.find((k) => k.id === targetId);
        if (key) {
          key.proxyMode = mode === "direct" ? "direct" : "pool";
          key.proxyPoolId = poolId || undefined;
        }
      }
    });
    const fresh = await loadState();
    return ok({
      data: {
        assignments: fresh.proxyAssignments.filter((a) => !(a.scope === scope && (a.targetId || "") === targetId) || a.mode === mode),
      },
    });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireAdmin(req);
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope") as Scope | null;
    const targetId = searchParams.get("targetId") || "";
    if (!scope || !["global", "provider", "key"].includes(scope)) {
      return badRequest("Query 'scope' must be global, provider, or key.", "invalid_scope");
    }
    await updateState((s) => {
      s.proxyAssignments = s.proxyAssignments.filter(
        (a) => !(a.scope === scope && (a.targetId || "") === (scope === "global" ? "" : targetId))
      );
      if (scope === "provider") {
        const provider = s.providers.find((p) => p.id === targetId);
        if (provider) {
          provider.proxyMode = "inherit";
          provider.proxyPoolId = undefined;
        }
        const media = s.mediaProviders.find((p) => p.id === targetId);
        if (media) {
          media.proxyMode = "inherit";
          media.proxyPoolId = undefined;
        }
      }
      if (scope === "key") {
        const key = s.apiKeys.find((k) => k.id === targetId);
        if (key) {
          key.proxyMode = "inherit";
          key.proxyPoolId = undefined;
        }
      }
    });
    return ok({ ok: true });
  } catch (err) {
    return adminError(err);
  }
}
