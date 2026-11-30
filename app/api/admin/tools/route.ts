import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { cliCatalog, renderSnippet } from "@/lib/cli/catalog";
import { CliCustomTool } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FORMATS = ["env", "json", "toml", "yaml", "ui"];

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const { searchParams } = new URL(req.url);
    const baseUrl = (searchParams.get("baseUrl") || "").trim() || "https://your-gateway.example.com";
    const model = (searchParams.get("model") || "").trim() || "gpt-4o-mini";
    const keyPlaceholder = "$BEXXGATE_API_KEY";
    const state = await loadState();
    return ok({
      catalog: cliCatalog.map((tool) => ({
        ...tool,
        rendered: renderSnippet(tool, baseUrl.replace(/\/+$/, ""), keyPlaceholder, model),
      })),
      custom: state.cliTools,
      baseUrl,
      model,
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
    const snippet = typeof body?.snippet === "string" ? body.snippet : "";
    const configFormat = typeof body?.configFormat === "string" ? body.configFormat : "env";
    if (!name) return badRequest("Field 'name' is required.", "missing_name");
    if (!snippet.trim()) return badRequest("Field 'snippet' is required.", "missing_snippet");
    if (!FORMATS.includes(configFormat)) {
      return badRequest("Field 'configFormat' must be env, json, toml, yaml, or ui.", "invalid_format");
    }
    const install: Record<string, string> = {};
    if (body?.install && typeof body.install === "object" && !Array.isArray(body.install)) {
      for (const [k, v] of Object.entries(body.install)) {
        if (typeof v === "string" && v.trim()) install[String(k).slice(0, 24)] = v.slice(0, 400);
      }
    }
    const state = await loadState();
    if (state.cliTools.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      return badRequest("A custom tool with that name already exists.", "duplicate_name");
    }
    const tool: CliCustomTool = {
      id: crypto.randomUUID(),
      name: name.slice(0, 80),
      description: typeof body?.description === "string" ? body.description.slice(0, 400) : "",
      docsUrl: typeof body?.docsUrl === "string" ? body.docsUrl.slice(0, 400) : "",
      apiShape: typeof body?.apiShape === "string" ? body.apiShape.slice(0, 80) : "OpenAI Chat Completions",
      configPath: typeof body?.configPath === "string" ? body.configPath.slice(0, 200) : "",
      configFormat: configFormat as CliCustomTool["configFormat"],
      snippet: snippet.slice(0, 8000),
      install,
      createdAt: Date.now(),
    };
    await updateState((s) => {
      s.cliTools.push(tool);
    });
    return ok({ data: tool });
  } catch (err) {
    return adminError(err);
  }
}
