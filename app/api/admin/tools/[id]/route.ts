import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

const FORMATS = ["env", "json", "toml", "yaml", "ui"];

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
    if (!state.cliTools.some((t) => t.id === params.id)) return badRequest("Custom tool not found.", "not_found");
    const patch: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      const name = body.name.trim().slice(0, 80);
      if (state.cliTools.some((t) => t.id !== params.id && t.name.toLowerCase() === name.toLowerCase())) {
        return badRequest("A custom tool with that name already exists.", "duplicate_name");
      }
      patch.name = name;
    }
    if (typeof body.description === "string") patch.description = body.description.slice(0, 400);
    if (typeof body.docsUrl === "string") patch.docsUrl = body.docsUrl.slice(0, 400);
    if (typeof body.apiShape === "string") patch.apiShape = body.apiShape.slice(0, 80);
    if (typeof body.configPath === "string") patch.configPath = body.configPath.slice(0, 200);
    if (body.configFormat !== undefined) {
      if (!FORMATS.includes(body.configFormat)) return badRequest("Field 'configFormat' is invalid.", "invalid_format");
      patch.configFormat = body.configFormat;
    }
    if (typeof body.snippet === "string" && body.snippet.trim()) patch.snippet = body.snippet.slice(0, 8000);
    if (body.install && typeof body.install === "object" && !Array.isArray(body.install)) {
      const install: Record<string, string> = {};
      for (const [k, v] of Object.entries(body.install)) {
        if (typeof v === "string" && v.trim()) install[String(k).slice(0, 24)] = v.slice(0, 400);
      }
      patch.install = install;
    }
    await updateState((s) => {
      const tool = s.cliTools.find((t) => t.id === params.id);
      if (tool) Object.assign(tool, patch);
    });
    const fresh = (await loadState()).cliTools.find((t) => t.id === params.id)!;
    return ok({ data: fresh });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.cliTools.some((t) => t.id === params.id)) return badRequest("Custom tool not found.", "not_found");
    await updateState((s) => {
      s.cliTools = s.cliTools.filter((t) => t.id !== params.id);
    });
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}
