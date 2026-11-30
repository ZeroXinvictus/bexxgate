import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { PlaygroundMessage, PlaygroundSession } from "@/lib/types";
import { defaultParams, normalizeMessage } from "@/lib/playground/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const session = state.playgroundSessions.find((s) => s.id === params.id);
    if (!session) return badRequest("Session not found.", "not_found");
    return ok({ data: session });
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
    const existing = state.playgroundSessions.find((s) => s.id === params.id);
    if (!existing) return badRequest("Session not found.", "not_found");
    const patch: Partial<PlaygroundSession> = { updatedAt: Date.now() };
    if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim().slice(0, 80);
    if (typeof body.model === "string" && body.model.trim()) patch.model = body.model.trim();
    if (body.apiKeyId === null) patch.apiKeyId = undefined;
    else if (typeof body.apiKeyId === "string") patch.apiKeyId = body.apiKeyId || undefined;
    if (typeof body.systemPrompt === "string") patch.systemPrompt = body.systemPrompt.slice(0, 32000);
    if (body.params && typeof body.params === "object") patch.params = defaultParams(body.params);
    if (Array.isArray(body.messages)) {
      const messages = body.messages
        .map((message: unknown, index: number) => normalizeMessage(message, index))
        .filter(Boolean) as PlaygroundMessage[];
      if (messages.length > 200) return badRequest("At most 200 messages are stored per session.", "too_many_messages");
      patch.messages = messages;
    }
    await updateState((s) => {
      const session = s.playgroundSessions.find((row) => row.id === params.id);
      if (session) Object.assign(session, patch);
    });
    const fresh = (await loadState()).playgroundSessions.find((s) => s.id === params.id)!;
    return ok({ data: fresh });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.playgroundSessions.some((s) => s.id === params.id)) return badRequest("Session not found.", "not_found");
    await updateState((s) => {
      s.playgroundSessions = s.playgroundSessions.filter((row) => row.id !== params.id);
    });
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}
