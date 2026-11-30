import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { serializePrompt } from "@/lib/api/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const prompt = state.prompts.find((p) => p.id === params.id);
    if (!prompt) return badRequest("Prompt not found.", "not_found");
    const versions = state.promptVersions
      .filter((v) => v.promptId === params.id)
      .sort((a, b) => b.version - a.version);
    const current = versions.find((v) => v.version === prompt.currentVersion) || versions[0] || null;
    return ok({
      data: serializePrompt(prompt, current ? current.content : null),
      versions,
      bindings: state.promptBindings.filter((b) => b.promptId === params.id),
    });
  } catch (err) {
    return adminError(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }
    const state = await loadState();
    const existing = state.prompts.find((p) => p.id === params.id);
    if (!existing) return badRequest("Prompt not found.", "not_found");

    const patch: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      const name = body.name.trim().slice(0, 80);
      if (state.prompts.some((p) => p.id !== params.id && p.name.toLowerCase() === name.toLowerCase())) {
        return badRequest("A prompt with that name already exists.", "duplicate_name");
      }
      patch.name = name;
    }
    if (typeof body.description === "string") patch.description = body.description.trim().slice(0, 400);
    if (Array.isArray(body.tags)) {
      patch.tags = body.tags
        .filter((t: unknown) => typeof t === "string" && t.trim())
        .map((t: string) => t.trim().slice(0, 24))
        .slice(0, 12);
    }
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
    patch.updatedAt = Date.now();

    await updateState((s) => {
      const prompt = s.prompts.find((p) => p.id === params.id);
      if (prompt) Object.assign(prompt, patch);
    });
    const fresh = (await loadState()).prompts.find((p) => p.id === params.id)!;
    const versions = state.promptVersions.filter((v) => v.promptId === params.id);
    const current = versions.find((v) => v.version === fresh.currentVersion) || versions[0] || null;
    return ok({ data: serializePrompt(fresh, current ? current.content : null) });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.prompts.some((p) => p.id === params.id)) return badRequest("Prompt not found.", "not_found");
    await updateState((s) => {
      s.prompts = s.prompts.filter((p) => p.id !== params.id);
      s.promptVersions = s.promptVersions.filter((v) => v.promptId !== params.id);
      s.promptBindings = s.promptBindings.filter((b) => b.promptId !== params.id);
    });
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}
