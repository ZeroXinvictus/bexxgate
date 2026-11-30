import { NextRequest } from "next/server";
import { executeTranscription } from "@/lib/media/execute";
import { mediaAuth, mediaError, recordMedia, preflight } from "@/lib/gateway/media-route";
import { jsonResponse, methodNotAllowed } from "@/lib/api/http";
import { getConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const ALLOWED = ["POST", "OPTIONS"];
const FORMATS = ["json", "text", "verbose_json", "srt", "vtt"];

async function fileBytes(value: unknown): Promise<{ filename: string; contentType: string; data: Uint8Array } | null> {
  if (!value || typeof value !== "object") return null;
  const file = value as File;
  if (typeof file.arrayBuffer !== "function") return null;
  const buffer = await file.arrayBuffer();
  if (buffer.byteLength === 0) return null;
  if (buffer.byteLength > 25 * 1024 * 1024) return null;
  return {
    filename: (file as any).name || "audio.mp3",
    contentType: file.type || "application/octet-stream",
    data: new Uint8Array(buffer),
  };
}

export async function OPTIONS() {
  return preflight(ALLOWED);
}

export function GET() {
  return methodNotAllowed(ALLOWED);
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) {
    return mediaError(400, "Transcriptions must be sent as multipart/form-data.", "invalid_content_type");
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return mediaError(400, "The multipart body could not be parsed.", "invalid_multipart");
  }

  const model = String(form.get("model") || "").trim();
  if (!model) return mediaError(400, "Field 'model' is required.", "missing_model");
  const file = await fileBytes(form.get("file"));
  if (!file) {
    return mediaError(400, "A non-empty 'file' part of at most 25 MB is required.", "missing_file");
  }
  const responseFormat = String(form.get("response_format") || "json");
  if (!FORMATS.includes(responseFormat)) {
    return mediaError(400, `Field 'response_format' must be one of ${FORMATS.join(", ")}.`, "invalid_format");
  }

  const auth = await mediaAuth(req, model);
  if (auth instanceof Response) return auth;

  const startedAt = Date.now();
  const cfg = getConfig();
  const result = await executeTranscription(auth.state, {
    model,
    file,
    language: (form.get("language") as string) || undefined,
    prompt: (form.get("prompt") as string) || undefined,
    responseFormat,
    temperature: form.get("temperature") ? Number(form.get("temperature")) : undefined,
    apiKeyId: auth.apiKeyId,
    timeoutMs: Math.min(cfg.requestTimeoutMs, 180000),
  });

  if (!result.ok) {
 const failure = result as import("@/lib/media/execute").MediaFailure;
    const status = failure.attempts[0]?.status === 404 ? 404 : 502;
    recordMedia(auth, {
      model,
      providerId: "",
      providerName: "none",
      mediaType: "stt",
      status,
      startedAt,
      error: failure.attempts.map((a) => `${a.providerName}: ${a.message}`).join(" | ").slice(0, 500),
    });
    return mediaError(
      status,
      failure.attempts[0]?.message || "All transcription providers failed.",
      status === 404 ? "model_not_found" : "transcription_failed",
      status === 404 ? "invalid_request_error" : "provider_error",
      { attempts: failure.attempts }
    );
  }

  recordMedia(auth, {
    model,
    providerId: result.providerId,
    providerName: result.providerName,
    mediaType: "stt",
    status: 200,
    startedAt,
  });

  if (responseFormat === "text" || responseFormat === "srt" || responseFormat === "vtt") {
    const text =
      typeof result.json?.text === "string"
        ? result.json.text
        : typeof result.json?.raw === "string"
          ? result.json.raw
          : JSON.stringify(result.json);
    return new Response(text, {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "x-bexxgate-provider": result.providerName,
      },
    });
  }

  return jsonResponse(result.json, 200, {
    "x-bexxgate-provider": result.providerName,
    "x-bexxgate-media": "stt",
  });
}
