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

async function toBytes(value: unknown): Promise<{ filename: string; contentType: string; data: Uint8Array } | null> {
  if (!value || typeof value !== "object") return null;
  const file = value as File;
  if (typeof file.arrayBuffer !== "function") return null;
  const buffer = await file.arrayBuffer();
  if (buffer.byteLength === 0) return null;
  if (buffer.byteLength > 25 * 1024 * 1024) return null;
  return {
    filename: (file as any).name || "image.png",
    contentType: file.type || "image/png",
    data: new Uint8Array(buffer),
  };
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) {
    return mediaError(400, "Image edits must be sent as multipart/form-data.", "invalid_content_type");
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return mediaError(400, "The multipart body could not be parsed.", "invalid_multipart");
  }

  const model = String(form.get("model") || "").trim();
  const prompt = String(form.get("prompt") || "").trim();
  if (!model) return mediaError(400, "Field 'model' is required.", "missing_model");
  if (!prompt) return mediaError(400, "Field 'prompt' is required.", "missing_prompt");

  const rawImages = [...form.getAll("image[]"), ...form.getAll("image")];
  const images: Array<{ filename: string; contentType: string; data: Uint8Array }> = [];
  for (const entry of rawImages) {
    const parsed = await toBytes(entry);
    if (parsed) images.push(parsed);
  }
  if (images.length === 0) {
    return mediaError(400, "At least one 'image' file part is required.", "missing_image");
  }
  if (images.length > 8) {
    return mediaError(400, "At most 8 image parts are supported.", "too_many_images");
  }
  const maskEntry = form.get("mask");
  const mask = maskEntry ? await toBytes(maskEntry) : null;

  const auth = await mediaAuth(req, model);
  if (auth instanceof Response) return auth;

  const nRaw = form.get("n");
  const n = nRaw ? Number(nRaw) : undefined;
  if (n !== undefined && (!Number.isInteger(n) || n < 1 || n > 10)) {
    return mediaError(400, "Field 'n' must be an integer between 1 and 10.", "invalid_n");
  }

  const startedAt = Date.now();
  const cfg = getConfig();
  const result = await executeImage(auth.state, {
    model,
    prompt,
    n,
    size: (form.get("size") as string) || undefined,
    quality: (form.get("quality") as string) || undefined,
    outputFormat: (form.get("output_format") as string) || undefined,
    background: (form.get("background") as string) || undefined,
    images,
    mask: mask || undefined,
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
      mediaType: "image_edit",
      status,
      startedAt,
      error: failure.attempts.map((a) => `${a.providerName}: ${a.message}`).join(" | ").slice(0, 500),
    });
    return mediaError(
      status,
      failure.attempts[0]?.message || "All image providers failed.",
      status === 404 ? "model_not_found" : "image_edit_failed",
      status === 404 ? "invalid_request_error" : "provider_error",
      { attempts: failure.attempts }
    );
  }

  recordMedia(auth, {
    model,
    providerId: result.providerId,
    providerName: result.providerName,
    mediaType: "image_edit",
    status: 200,
    startedAt,
  });
  return jsonResponse(result.json, 200, {
    "x-bexxgate-provider": result.providerName,
    "x-bexxgate-media": "image_edit",
  });
}
