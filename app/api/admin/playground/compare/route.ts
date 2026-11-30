import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState } from "@/lib/store/store";
import { getConfig } from "@/lib/config";
import { runCompare } from "@/lib/playground/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req);
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }
    const models = Array.isArray(body?.models)
      ? [...new Set<string>(body.models.filter((m: unknown) => typeof m === "string" && m.trim()).map((m: string) => m.trim()))]
      : [];
    if (models.length < 2) return badRequest("Field 'models' must list at least two model ids.", "too_few_models");
    if (models.length > 5) return badRequest("Field 'models' supports at most five model ids.", "too_many_models");
    const prompt = typeof body?.prompt === "string" ? body.prompt : "";
    if (!prompt.trim()) return badRequest("Field 'prompt' is required.", "missing_prompt");
    if (prompt.length > 32000) return badRequest("Field 'prompt' must be at most 32000 characters.", "prompt_too_long");

    const state = await loadState();
    const cfg = getConfig();
    const timeoutMs = Math.min(Math.max(Number(body?.timeoutMs) || cfg.requestTimeoutMs, 5000), 300000);
    const rows = await runCompare(state, models, {
      prompt,
      systemPrompt: typeof body?.systemPrompt === "string" ? body.systemPrompt : undefined,
      temperature: typeof body?.temperature === "number" ? body.temperature : undefined,
      maxTokens: Number.isInteger(body?.maxTokens) ? body.maxTokens : undefined,
      apiKeyId: typeof body?.apiKeyId === "string" ? body.apiKeyId : undefined,
      timeoutMs,
    });
    return ok({ data: rows });
  } catch (err) {
    return adminError(err);
  }
}
