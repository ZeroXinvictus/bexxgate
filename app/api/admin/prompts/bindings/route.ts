import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { PromptBinding } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SCOPES: PromptBinding["scope"][] = ["global", "combo", "key", "model"];
const MODES: PromptBinding["mode"][] = ["prepend", "append", "replace", "if-missing"];

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    return ok({ data: state.promptBindings });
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
    const promptId = typeof body?.promptId === "string" ? body.promptId : "";
    const scope = body?.scope as PromptBinding["scope"];
    const mode = body?.mode as PromptBinding["mode"];
    const targetId = typeof body?.targetId === "string" ? body.targetId.trim() : "";
    if (!SCOPES.includes(scope)) {
      return badRequest("Field 'scope' must be global, combo, key, or model.", "invalid_scope");
    }
    if (!MODES.includes(mode)) {
      return badRequest("Field 'mode' must be prepend, append, replace, or if-missing.", "invalid_mode");
    }
    const state = await loadState();
    if (!state.prompts.some((p) => p.id === promptId)) return badRequest("Prompt not found.", "not_found");
    if (scope !== "global" && !targetId) {
      return badRequest("Field 'targetId' is required unless the scope is global.", "missing_target");
    }
    if (scope === "model" && !state.modelMap.some((m) => m.virtualModel === targetId) && !state.providers.some((p) => p.modelIds.includes(targetId))) {
      return badRequest("That model is not served by any combo or provider.", "unknown_model");
    }
    if (scope === "key" && !state.apiKeys.some((k) => k.id === targetId)) {
      return badRequest("API key not found.", "not_found");
    }
    if (state.promptBindings.some((b) => b.promptId === promptId && b.scope === scope && b.targetId === (scope === "global" ? "" : targetId) && b.mode === mode)) {
      return badRequest("That binding already exists.", "duplicate_binding");
    }
    const priority = Number.isInteger(body?.priority) ? Number(body.priority) : 100;
    if (priority < 0 || priority > 10000) {
      return badRequest("Field 'priority' must be between 0 and 10000.", "invalid_priority");
    }
    const binding: PromptBinding = {
      id: crypto.randomUUID(),
      promptId,
      scope,
      targetId: scope === "global" ? "" : targetId,
      mode,
      priority,
      enabled: body?.enabled === undefined ? true : Boolean(body.enabled),
    };
    await updateState((s) => {
      s.promptBindings.push(binding);
    });
    return ok({ data: binding });
  } catch (err) {
    return adminError(err);
  }
}
