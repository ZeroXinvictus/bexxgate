import crypto from "crypto";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { PromptVersion } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    if (!state.prompts.some((p) => p.id === params.id)) return badRequest("Prompt not found.", "not_found");
    const versions = state.promptVersions
      .filter((v) => v.promptId === params.id)
      .sort((a, b) => b.version - a.version);
    return ok({ data: versions });
  } catch (err) {
    return adminError(err);
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }
    const content = typeof body?.content === "string" ? body.content : "";
    if (!content.trim()) return badRequest("Field 'content' is required.", "missing_content");
    if (content.length > 64000) return badRequest("Field 'content' must be at most 64000 characters.", "content_too_long");
    if (body?.restoreVersion !== undefined) {
      const restoreVersion = Number(body.restoreVersion);
      if (!Number.isInteger(restoreVersion) || restoreVersion < 1) {
        return badRequest("Field 'restoreVersion' must be a positive integer.", "invalid_version");
      }
    }

    const state = await loadState();
    const prompt = state.prompts.find((p) => p.id === params.id);
    if (!prompt) return badRequest("Prompt not found.", "not_found");

    let contentToUse = content;
    if (body?.restoreVersion !== undefined) {
      const source = state.promptVersions.find(
        (v) => v.promptId === params.id && v.version === Number(body.restoreVersion)
      );
      if (!source) return badRequest("That prompt version does not exist.", "version_not_found");
      contentToUse = source.content;
    }

    const nextVersion =
      state.promptVersions
        .filter((v) => v.promptId === params.id)
        .reduce((max, v) => Math.max(max, v.version), 0) + 1;
    const version: PromptVersion = {
      id: crypto.randomUUID(),
      promptId: params.id,
      version: nextVersion,
      content: contentToUse,
      createdAt: Date.now(),
      note:
        typeof body?.note === "string"
          ? body.note.slice(0, 200)
          : body?.restoreVersion !== undefined
          ? `Restored from v${body.restoreVersion}`
          : "",
    };

    await updateState((s) => {
      s.promptVersions.push(version);
      const row = s.prompts.find((p) => p.id === params.id);
      if (row) {
        row.currentVersion = nextVersion;
        row.updatedAt = Date.now();
      }
    });
    return ok({ data: version });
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
    const version = Number(body?.version);
    if (!Number.isInteger(version) || version < 1) {
      return badRequest("Field 'version' must be a positive integer.", "invalid_version");
    }
    const state = await loadState();
    if (!state.prompts.some((p) => p.id === params.id)) return badRequest("Prompt not found.", "not_found");
    if (!state.promptVersions.some((v) => v.promptId === params.id && v.version === version)) {
      return badRequest("That prompt version does not exist.", "version_not_found");
    }
    await updateState((s) => {
      const row = s.prompts.find((p) => p.id === params.id);
      if (row) {
        row.currentVersion = version;
        row.updatedAt = Date.now();
      }
    });
    return ok({ ok: true, promptId: params.id, currentVersion: version });
  } catch (err) {
    return adminError(err);
  }
}
