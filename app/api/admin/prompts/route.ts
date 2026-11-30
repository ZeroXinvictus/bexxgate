import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { serializePrompt } from "@/lib/api/serialize";
import { Prompt, PromptVersion } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function currentContent(state: any, promptId: string): string | null {
  const prompt = state.prompts.find((p: Prompt) => p.id === promptId);
  if (!prompt) return null;
  const version = state.promptVersions.find(
    (v: PromptVersion) => v.promptId === promptId && v.version === prompt.currentVersion
  );
  return version ? version.content : null;
}

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    return ok({
      data: state.prompts.map((prompt) => serializePrompt(prompt, currentContent(state, prompt.id))),
      bindings: state.promptBindings,
    });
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
    const content = typeof body?.content === "string" ? body.content : "";
    if (!name) return badRequest("Field 'name' is required.", "missing_name");
    if (name.length > 80) return badRequest("Field 'name' must be at most 80 characters.", "name_too_long");
    if (!content.trim()) return badRequest("Field 'content' is required.", "missing_content");
    if (content.length > 64000) return badRequest("Field 'content' must be at most 64000 characters.", "content_too_long");
    const tags = Array.isArray(body?.tags)
      ? body.tags.filter((t: unknown) => typeof t === "string" && t.trim()).map((t: string) => t.trim().slice(0, 24)).slice(0, 12)
      : [];

    const state = await loadState();
    if (state.prompts.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return badRequest("A prompt with that name already exists.", "duplicate_name");
    }

    const now = Date.now();
    const prompt: Prompt = {
      id: crypto.randomUUID(),
      name,
      description: typeof body?.description === "string" ? body.description.trim().slice(0, 400) : "",
      tags,
      enabled: body?.enabled === undefined ? true : Boolean(body.enabled),
      currentVersion: 1,
      createdAt: now,
      updatedAt: now,
    };
    const version: PromptVersion = {
      id: crypto.randomUUID(),
      promptId: prompt.id,
      version: 1,
      content,
      createdAt: now,
      note: typeof body?.note === "string" ? body.note.slice(0, 200) : "Initial version",
    };

    await updateState((s) => {
      s.prompts.push(prompt);
      s.promptVersions.push(version);
    });
    return ok({ data: serializePrompt(prompt, content) });
  } catch (err) {
    return adminError(err);
  }
}
