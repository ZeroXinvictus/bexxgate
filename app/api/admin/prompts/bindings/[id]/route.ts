import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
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
    if (!state.promptBindings.some((b) => b.id === params.id)) return badRequest("Binding not found.", "not_found");
    const patch: Record<string, unknown> = {};
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
    if (body.priority !== undefined) {
      const priority = Number(body.priority);
      if (!Number.isInteger(priority) || priority < 0 || priority > 10000) {
        return badRequest("Field 'priority' must be between 0 and 10000.", "invalid_priority");
      }
      patch.priority = priority;
    }
    if (body.mode !== undefined) {
      if (!["prepend", "append", "replace", "if-missing"].includes(body.mode)) {
        return badRequest("Field 'mode' is invalid.", "invalid_mode");
      }
      patch.mode = body.mode;
    }
    await updateState((s) => {
      const binding = s.promptBindings.find((b) => b.id === params.id);
      if (binding) Object.assign(binding, patch);
    });
    const fresh = (await loadState()).promptBindings.find((b) => b.id === params.id)!;
    return ok({ data: fresh });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.promptBindings.some((b) => b.id === params.id)) return badRequest("Binding not found.", "not_found");
    await updateState((s) => {
      s.promptBindings = s.promptBindings.filter((b) => b.id !== params.id);
    });
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}
