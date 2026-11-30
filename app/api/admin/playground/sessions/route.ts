import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { PlaygroundSession } from "@/lib/types";
import { defaultParams } from "@/lib/playground/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SESSIONS = 100;

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    return ok({
      data: state.playgroundSessions.map((session) => ({
        id: session.id,
        name: session.name,
        model: session.model,
        apiKeyId: session.apiKeyId || null,
        systemPrompt: session.systemPrompt,
        params: session.params,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        messageCount: session.messages.length,
      })),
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
    const model = typeof body?.model === "string" ? body.model.trim() : "";
    if (!name) return badRequest("Field 'name' is required.", "missing_name");
    if (!model) return badRequest("Field 'model' is required.", "missing_model");
    const state = await loadState();
    if (state.playgroundSessions.length >= MAX_SESSIONS) {
      return badRequest(`At most ${MAX_SESSIONS} playground sessions are stored. Delete one first.`, "too_many_sessions");
    }
    const now = Date.now();
    const session: PlaygroundSession = {
      id: crypto.randomUUID(),
      name: name.slice(0, 80),
      model,
      apiKeyId: typeof body?.apiKeyId === "string" && body.apiKeyId ? body.apiKeyId : undefined,
      systemPrompt: typeof body?.systemPrompt === "string" ? body.systemPrompt.slice(0, 32000) : "",
      params: defaultParams(body?.params || body),
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    await updateState((s) => {
      s.playgroundSessions.unshift(session);
    });
    return ok({ data: session });
  } catch (err) {
    return adminError(err);
  }
}
