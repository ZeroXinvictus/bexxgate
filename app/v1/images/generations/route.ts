import { NextRequest } from "next/server";
import { executeImage } from "@/lib/media/execute";
import { mediaAuth, mediaError, recordMedia, preflight } from "@/lib/gateway/media-route";
import { jsonResponse, methodNotAllowed } from "@/lib/api/http";
import { getConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = ["POST", "OPTIONS"];

export async function OPTIONS() {
  return preflight(ALLOWED);
}

export function GET() {
  return methodNotAllowed(ALLOWED);
}

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return mediaError(400, "Request body is not valid JSON.", "invalid_json");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return mediaError(400, "Request body must be a JSON object.", "invalid_body");
  }
  if (typeof body.model !== "string" || !body.model.trim()) {
    return mediaError(400, "Field 'model' is required.", "missing_model");
  }
  if (typeof body.prompt !== "string" || !body.prompt.trim()) {
    return mediaError(400, "Field 'prompt' is required.", "missing_prompt");
  }
  if (body.prompt.length > 32000) {
    return mediaError(400, "Field 'prompt' must be at most 32000 characters.", "prompt_too_long");
  }
  if (body.n !== undefined && (!Number.isInteger(body.n) || body.n < 1 || body.n > 10)) {
    return mediaError(400, "Field 'n' must be an integer between 1 and 10.", "invalid_n");
  }

  const auth = await mediaAuth(req, body.model);
  if (auth instanceof Response) return auth;

  const startedAt = Date.now();
  const cfg = getConfig();
  const result = await executeImage(auth.state, {
    model: body.model,
    prompt: body.prompt,
    n: body.n,
    size: typeof body.size === "string" ? body.size : undefined,
    quality: typeof body.quality === "string" ? body.quality : undefined,
    outputFormat: typeof body.output_format === "string" ? body.output_format : undefined,
    background: typeof body.background === "string" ? body.background : undefined,
    apiKeyId: auth.apiKeyId,
    timeoutMs: Math.min(cfg.requestTimeoutMs, 180000),
  });

  if (!result.ok) {
 const failure = result as import("@/lib/media/execute").MediaFailure;
    const status = failure.attempts[0]?.status === 404 ? 404 : 502;
    recordMedia(auth, {
      model: body.model,
      providerId: "",
      providerName: "none",
      mediaType: "image",
      status,
      startedAt,
      error: failure.attempts.map((a) => `${a.providerName}: ${a.message}`).join(" | ").slice(0, 500),
    });
    return mediaError(
      status,
      failure.attempts[0]?.message || "All image providers failed.",
      status === 404 ? "model_not_found" : "image_generation_failed",
      status === 404 ? "invalid_request_error" : "provider_error",
      { attempts: failure.attempts }
    );
  }

  recordMedia(auth, {
    model: body.model,
    providerId: result.providerId,
    providerName: result.providerName,
    mediaType: "image",
    status: 200,
    startedAt,
  });

  return jsonResponse(result.json, 200, {
    "x-bexxgate-provider": result.providerName,
    "x-bexxgate-media": "image",
  });
}
