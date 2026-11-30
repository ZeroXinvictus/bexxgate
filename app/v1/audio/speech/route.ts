import { NextRequest } from "next/server";
import { executeSpeech } from "@/lib/media/execute";
import { mediaAuth, mediaError, recordMedia, preflight } from "@/lib/gateway/media-route";
import { methodNotAllowed } from "@/lib/api/http";
import { getConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const ALLOWED = ["POST", "OPTIONS"];
const FORMATS = ["mp3", "opus", "aac", "flac", "wav", "pcm"];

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
  if (typeof body.input !== "string" || !body.input.trim()) {
    return mediaError(400, "Field 'input' is required.", "missing_input");
  }
  if (body.input.length > 4096) {
    return mediaError(400, "Field 'input' must be at most 4096 characters.", "input_too_long");
  }
  if (body.voice !== undefined && typeof body.voice !== "string") {
    return mediaError(400, "Field 'voice' must be a string.", "invalid_voice");
  }
  const format = typeof body.response_format === "string" ? body.response_format : "mp3";
  if (!FORMATS.includes(format)) {
    return mediaError(400, `Field 'response_format' must be one of ${FORMATS.join(", ")}.`, "invalid_format");
  }
  if (body.speed !== undefined && (typeof body.speed !== "number" || body.speed < 0.25 || body.speed > 4)) {
    return mediaError(400, "Field 'speed' must be between 0.25 and 4.", "invalid_speed");
  }

  const auth = await mediaAuth(req, body.model);
  if (auth instanceof Response) return auth;

  const startedAt = Date.now();
  const cfg = getConfig();
  const result = await executeSpeech(auth.state, {
    model: body.model,
    input: body.input,
    voice: typeof body.voice === "string" ? body.voice : "alloy",
    responseFormat: format,
    speed: typeof body.speed === "number" ? body.speed : undefined,
    instructions: typeof body.instructions === "string" ? body.instructions : undefined,
    apiKeyId: auth.apiKeyId,
    timeoutMs: Math.min(cfg.requestTimeoutMs, 120000),
  });

  if (!result.ok) {
 const failure = result as import("@/lib/media/execute").MediaFailure;
    const status = failure.attempts[0]?.status === 404 ? 404 : 502;
    recordMedia(auth, {
      model: body.model,
      providerId: "",
      providerName: "none",
      mediaType: "tts",
      status,
      startedAt,
      error: failure.attempts.map((a) => `${a.providerName}: ${a.message}`).join(" | ").slice(0, 500),
    });
    return mediaError(
      status,
      failure.attempts[0]?.message || "All speech providers failed.",
      status === 404 ? "model_not_found" : "speech_generation_failed",
      status === 404 ? "invalid_request_error" : "provider_error",
      { attempts: failure.attempts }
    );
  }

  recordMedia(auth, {
    model: body.model,
    providerId: result.providerId,
    providerName: result.providerName,
    mediaType: "tts",
    status: 200,
    startedAt,
  });

  return new Response(result.bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      "content-type": result.contentType,
      "content-length": String(result.bytes.byteLength),
      "cache-control": "no-store",
      "x-bexxgate-provider": result.providerName,
      "x-bexxgate-media": "tts",
    },
  });
}
