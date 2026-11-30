import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState } from "@/lib/store/store";
import { getConfig } from "@/lib/config";
import { runCompare, runLoad, saveTesterRun, summarize } from "@/lib/playground/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const KINDS = ["connection", "capabilities", "batch", "load"];

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    return ok({ data: state.testerRuns });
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
    const kind = typeof body?.kind === "string" ? body.kind : "capabilities";
    if (!KINDS.includes(kind)) {
      return badRequest("Field 'kind' must be connection, capabilities, batch, or load.", "invalid_kind");
    }
    const prompt =
      typeof body?.prompt === "string" && body.prompt.trim()
        ? body.prompt
        : "Reply with the single word OK.";
    if (prompt.length > 32000) return badRequest("Field 'prompt' must be at most 32000 characters.", "prompt_too_long");

    const state = await loadState();
    const cfg = getConfig();
    const timeoutMs = Math.min(Math.max(Number(body?.timeoutMs) || cfg.requestTimeoutMs, 5000), 300000);

    if (kind === "load") {
      const model = typeof body?.model === "string" ? body.model.trim() : "";
      if (!model) return badRequest("Field 'model' is required for a load run.", "missing_model");
      const iterations = Math.min(Math.max(Math.round(Number(body?.iterations) || 5), 1), 50);
      const concurrency = Math.min(Math.max(Math.round(Number(body?.concurrency) || 2), 1), 10);
      const rows = await runLoad(
        state,
        model,
        {
          prompt,
          systemPrompt: typeof body?.systemPrompt === "string" ? body.systemPrompt : undefined,
          temperature: 0,
          maxTokens: Number.isInteger(body?.maxTokens) ? body.maxTokens : 64,
          apiKeyId: typeof body?.apiKeyId === "string" ? body.apiKeyId : undefined,
          timeoutMs,
        },
        iterations,
        concurrency
      );
      const summary = { ...summarize(rows), kind, model, iterations, concurrency };
      const run = await saveTesterRun("load", rows, summary);
      return ok({ data: run });
    }

    const models = Array.isArray(body?.models)
      ? [...new Set<string>(body.models.filter((m: unknown) => typeof m === "string" && m.trim()).map((m: string) => m.trim()))]
      : [];
    if (models.length === 0) return badRequest("Field 'models' must list at least one model id.", "missing_models");
    if (models.length > 10) return badRequest("Field 'models' supports at most ten model ids.", "too_many_models");

    const rows = await runCompare(state, models, {
      prompt,
      systemPrompt: typeof body?.systemPrompt === "string" ? body.systemPrompt : undefined,
      temperature: 0,
      maxTokens: Number.isInteger(body?.maxTokens) ? body.maxTokens : 64,
      apiKeyId: typeof body?.apiKeyId === "string" ? body.apiKeyId : undefined,
      timeoutMs,
    });
    const summary = { ...summarize(rows), kind, models };
    const run = await saveTesterRun(kind === "connection" ? "connection" : kind === "batch" ? "batch" : "capabilities", rows, summary);
    return ok({ data: run });
  } catch (err) {
    return adminError(err);
  }
}
