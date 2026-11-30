import crypto from "crypto";
import { BexxState, MediaCategory, MediaProvider, ProxyEntry } from "../types";
import { decryptSecret } from "../encrypt";
import { httpRequest } from "../net/http";
import { resolveProxy, markProxyResult } from "../net/proxy";
import { loggerFor } from "../logger";

const mediaLog = loggerFor("provider");

export interface MediaTarget {
  provider: MediaProvider;
  model: string;
}

export interface MediaRequestBase {
  model: string;
  apiKeyId?: string;
  timeoutMs?: number;
  proxy?: ProxyEntry | null;
}

export interface MediaTextResult {
  ok: true;
  providerId: string;
  providerName: string;
  status: number;
  json: any;
  contentType: string;
}

export interface MediaBinaryResult {
  ok: true;
  providerId: string;
  providerName: string;
  status: number;
  bytes: Uint8Array;
  contentType: string;
}

export interface MediaFailure {
  ok: false;
  attempts: Array<{ providerName: string; status: number; message: string }>;
}

export function mediaKey(p: MediaProvider): string {
  try {
    return decryptSecret(p.apiKeyEnc);
  } catch {
    return "";
  }
}

export function mediaHeaders(p: MediaProvider, apiKey: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...p.headers, ...extra };
  if (p.type === "elevenlabs") headers["xi-api-key"] = apiKey;
  else if (p.type === "gemini") headers["x-goog-api-key"] = apiKey;
  else headers["authorization"] = `Bearer ${apiKey}`;
  return headers;
}

function base(p: MediaProvider): string {
  return p.baseUrl.replace(/\/+$/, "");
}

export function mediaTargets(state: BexxState, category: MediaCategory, model: string): MediaTarget[] {
  const out: MediaTarget[] = [];
  for (const provider of state.mediaProviders) {
    if (!provider.enabled || provider.category !== category) continue;
    if (provider.models.length > 0 && !provider.models.includes(model)) continue;
    out.push({ provider, model });
  }
  if (out.length === 0 && (category === "image" || category === "tts" || category === "stt")) {
    for (const provider of state.providers) {
      if (!provider.enabled || provider.type === "anthropic" || provider.type === "gemini") continue;
      if (!provider.modelIds.includes(model)) continue;
      out.push({
        provider: {
          id: provider.id,
          name: provider.name,
          category,
          type: provider.type === "custom" ? "custom" : "openai",
          baseUrl: provider.baseUrl,
          apiKeyEnc: provider.apiKeyEnc,
          headers: provider.headers,
          models: provider.modelIds,
          enabled: provider.enabled,
          createdAt: provider.createdAt,
        },
        model,
      });
    }
  }
  return out;
}

function multipart(
 fields: Record<string, string | undefined>,
 files: Array<{ field: string; filename: string; contentType: string; data: Uint8Array }> = []
): { body: Buffer; contentType: string } {
 const boundary = "bexx" + crypto.randomBytes(12).toString("hex");
 const parts: Buffer[] = [];
 for (const [key, value] of Object.entries(fields)) {
  if (value === undefined) continue;
  parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`));
 }
 for (const file of files) {
  parts.push(
   Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`
   )
  );
  parts.push(Buffer.from(file.data));
  parts.push(Buffer.from("\r\n"));
 }
 parts.push(Buffer.from(`--${boundary}--\r\n`));
 return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}

async function proxyFor(state: BexxState, providerId: string, apiKeyId?: string): Promise<ProxyEntry | null> {
  return resolveProxy(state, { providerId, apiKeyId });
}

function pickContentType(headers: Headers, fallback: string): string {
  return headers.get("content-type") || fallback;
}

async function readJsonSafe(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text.slice(0, 400) };
  }
}

export interface ImageRequest extends MediaRequestBase {
  prompt: string;
  n?: number;
  size?: string;
  quality?: string;
  outputFormat?: string;
  background?: string;
  images?: Array<{ filename: string; contentType: string; data: Uint8Array }>;
  mask?: { filename: string; contentType: string; data: Uint8Array };
  providerId?: string;
}

function translateSize(size: string | undefined): string {
  if (!size) return "1024x1024";
  return size;
}

function stabilityEndpoint(model: string): { path: string; model: string } {
  const lower = model.toLowerCase();
  if (lower.includes("ultra")) return { path: "/v2beta/stable-image/generate/ultra", model: "ultra" };
  if (lower.includes("sd3")) return { path: "/v2beta/stable-image/generate/sd3", model: "sd3" };
  return { path: "/v2beta/stable-image/generate/core", model: "core" };
}

export async function executeImage(
  state: BexxState,
  req: ImageRequest
): Promise<MediaTextResult | MediaFailure> {
  const targets = mediaTargets(state, "image", req.model).filter(
    (t) => !req.providerId || t.provider.id === req.providerId
  );
  const attempts: Array<{ providerName: string; status: number; message: string }> = [];
  if (targets.length === 0) {
    return { ok: false, attempts: [{ providerName: "-", status: 404, message: `No image provider serves model '${req.model}'.` }] };
  }

  for (const target of targets) {
    const { provider } = target;
    const key = mediaKey(provider);
    const proxy = req.proxy !== undefined ? req.proxy : await proxyFor(state, provider.id, req.apiKeyId);
    const started = Date.now();
    try {
      let url: string;
      let init: { method: string; headers: Record<string, string>; body: any };
      let contentType = "application/json";

      if (provider.type === "stability") {
        const targetPath = stabilityEndpoint(req.model);
        const fields: Record<string, string | undefined> = {
          prompt: req.prompt,
          aspect_ratio: undefined,
          output_format: req.outputFormat === "jpeg" ? "jpeg" : "png",
        };
        if (req.size && req.size.includes("x")) {
          const [w, h] = req.size.split("x").map(Number);
          if (w && h) {
            const ratio = w / h;
            fields.aspect_ratio =
              Math.abs(ratio - 1) < 0.02 ? "1:1" : ratio > 1.7 ? "16:9" : ratio > 1.4 ? "3:2" : ratio > 1.1 ? "4:3" : ratio < 0.6 ? "9:16" : "3:4";
          }
        }
        url = `${base(provider)}${targetPath.path}`;
        const build = multipart(fields, req.images?.[0] ? [{ field: "image", ...req.images[0] }] : []);
        init = {
          method: "POST",
          headers: mediaHeaders(provider, key, { accept: "application/json", "content-type": build.contentType }),
          body: build.body,
        };
        contentType = build.contentType;
      } else if (provider.type === "gemini") {
        const parts: any[] = [{ text: req.prompt }];
        for (const image of req.images || []) {
          parts.push({ inlineData: { mimeType: image.contentType, data: Buffer.from(image.data).toString("base64") } });
        }
        url = `${base(provider)}/v1beta/models/${encodeURIComponent(req.model)}:generateContent`;
        init = {
          method: "POST",
          headers: mediaHeaders(provider, key, { "content-type": "application/json" }),
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
          }),
        };
      } else if (req.images && req.images.length > 0) {
 const files = req.images.map((image) => ({ field: "image[]", ...image }));
 if (req.mask) files.push({ field: "mask", ...req.mask });
 const build = multipart(
  {
   model: req.model,
   prompt: req.prompt,
   n: String(req.n || 1),
   size: translateSize(req.size),
   ...(req.quality ? { quality: req.quality } : {}),
   ...(req.outputFormat ? { output_format: req.outputFormat } : {}),
  },
  files
 );
 url = `${base(provider)}/v1/images/edits`;
 init = {
  method: "POST",
  headers: mediaHeaders(provider, key, { "content-type": build.contentType }),
  body: build.body,
 };
 contentType = build.contentType;
 } else {
 url = `${base(provider)}/v1/images/generations`;
        init = {
          method: "POST",
          headers: mediaHeaders(provider, key, { "content-type": "application/json" }),
          body: JSON.stringify({
            model: req.model,
            prompt: req.prompt,
            n: req.n || 1,
            size: translateSize(req.size),
            ...(req.quality ? { quality: req.quality } : {}),
            ...(req.outputFormat ? { output_format: req.outputFormat } : {}),
            ...(req.background ? { background: req.background } : {}),
          }),
        };
      }

      const res = await httpRequest(url, {
        ...init,
        timeoutMs: req.timeoutMs || 180000,
        proxy,
      });
      const latency = Date.now() - started;
      if (proxy) void markProxyResult(proxy.id, res.ok, latency);
      if (!res.ok) {
        const text = await res.text();
        attempts.push({ providerName: provider.name, status: res.status, message: text.slice(0, 300) });
        if (res.status === 429 || res.status >= 500) continue;
        break;
      }

      if (provider.type === "stability") {
        const parsed = await readJsonSafe(res);
        const b64 = parsed?.image || parsed?.artifacts?.[0]?.base64;
        if (!b64) {
          attempts.push({ providerName: provider.name, status: 502, message: "provider returned no image payload" });
          continue;
        }
        const format = parsed?.output_format || req.outputFormat || "png";
        return {
          ok: true,
          providerId: provider.id,
          providerName: provider.name,
          status: res.status,
          json: { created: Math.floor(Date.now() / 1000), data: [{ b64_json: b64 }], output_format: format },
          contentType: "application/json",
        };
      }

      if (provider.type === "gemini") {
        const parsed = await readJsonSafe(res);
        const parts = parsed?.candidates?.[0]?.content?.parts || [];
        const imagePart = parts.find((p: any) => p.inlineData?.mimeType?.startsWith("image/"));
        if (!imagePart) {
          attempts.push({ providerName: provider.name, status: 502, message: "Gemini returned no image part" });
          continue;
        }
        return {
          ok: true,
          providerId: provider.id,
          providerName: provider.name,
          status: res.status,
          json: { created: Math.floor(Date.now() / 1000), data: [{ b64_json: imagePart.inlineData.data }] },
          contentType: "application/json",
        };
      }

      const parsed = await readJsonSafe(res);
      return {
        ok: true,
        providerId: provider.id,
        providerName: provider.name,
        status: res.status,
        json: parsed,
        contentType: pickContentType(res.headers, contentType),
      };
    } catch (err: any) {
      if (proxy) void markProxyResult(proxy.id, false, Date.now() - started, { error: err?.message });
      mediaLog.warn("image attempt failed", { providerId: provider.id, message: String(err?.message || err) });
      attempts.push({ providerName: provider.name, status: 502, message: String(err?.message || err) });
    }
  }

  return { ok: false, attempts };
}

export interface SpeechRequest extends MediaRequestBase {
  input: string;
  voice: string;
  responseFormat?: string;
  speed?: number;
  instructions?: string;
  providerId?: string;
}

export async function executeSpeech(
  state: BexxState,
  req: SpeechRequest
): Promise<MediaBinaryResult | MediaFailure> {
  const targets = mediaTargets(state, "tts", req.model).filter(
    (t) => !req.providerId || t.provider.id === req.providerId
  );
  const attempts: Array<{ providerName: string; status: number; message: string }> = [];
  if (targets.length === 0) {
    return { ok: false, attempts: [{ providerName: "-", status: 404, message: `No text-to-speech provider serves model '${req.model}'.` }] };
  }
  const format = req.responseFormat || "mp3";

  for (const target of targets) {
    const { provider } = target;
    const key = mediaKey(provider);
    const proxy = req.proxy !== undefined ? req.proxy : await proxyFor(state, provider.id, req.apiKeyId);
    const started = Date.now();
    try {
      let url: string;
      let method = "POST";
      let headers: Record<string, string>;
      let body: any;
      let fallbackType = format === "wav" ? "audio/wav" : format === "opus" ? "audio/ogg" : "audio/mpeg";

      if (provider.type === "elevenlabs") {
        const voice = req.voice || "21m00Tcm4TlvDq8ikWAM";
        url = `${base(provider)}/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`;
        headers = mediaHeaders(provider, key, {
          "content-type": "application/json",
          accept: "audio/mpeg",
        });
        body = JSON.stringify({
          text: req.input,
          model_id: req.model || "eleven_multilingual_v2",
          ...(req.speed ? { voice_settings: { speed: req.speed } } : {}),
        });
      } else if (provider.type === "gemini") {
        url = `${base(provider)}/v1beta/models/${encodeURIComponent(req.model)}:generateContent`;
        headers = mediaHeaders(provider, key, { "content-type": "application/json", accept: "application/json" });
        body = JSON.stringify({
          contents: [{ role: "user", parts: [{ text: req.input }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: req.voice || "Kore" } } },
          },
        });
      } else {
        url = `${base(provider)}/v1/audio/speech`;
        headers = mediaHeaders(provider, key, { "content-type": "application/json", accept: fallbackType });
        body = JSON.stringify({
          model: req.model,
          input: req.input,
          voice: req.voice || "alloy",
          response_format: format,
          ...(req.speed ? { speed: req.speed } : {}),
          ...(req.instructions ? { instructions: req.instructions } : {}),
        });
      }

      const res = await httpRequest(url, { method, headers, body, timeoutMs: req.timeoutMs || 120000, proxy });
      const latency = Date.now() - started;
      if (proxy) void markProxyResult(proxy.id, res.ok, latency);
      if (!res.ok) {
        const text = await res.text();
        attempts.push({ providerName: provider.name, status: res.status, message: text.slice(0, 300) });
        if (res.status === 429 || res.status >= 500) continue;
        break;
      }

      if (provider.type === "gemini") {
        const parsed = await readJsonSafe(res);
        const parts = parsed?.candidates?.[0]?.content?.parts || [];
        const audio = parts.find((p: any) => p.inlineData?.mimeType?.startsWith("audio/"));
        if (!audio) {
          attempts.push({ providerName: provider.name, status: 502, message: "Gemini returned no audio part" });
          continue;
        }
        return {
          ok: true,
          providerId: provider.id,
          providerName: provider.name,
          status: res.status,
          bytes: Uint8Array.from(Buffer.from(audio.inlineData.data, "base64")),
          contentType: audio.inlineData.mimeType,
        };
      }

      const bytes = new Uint8Array(await res.arrayBuffer());
      return {
        ok: true,
        providerId: provider.id,
        providerName: provider.name,
        status: res.status,
        bytes,
        contentType: pickContentType(res.headers, fallbackType),
      };
    } catch (err: any) {
      if (proxy) void markProxyResult(proxy.id, false, Date.now() - started, { error: err?.message });
      attempts.push({ providerName: provider.name, status: 502, message: String(err?.message || err) });
    }
  }
  return { ok: false, attempts };
}

export interface TranscriptionRequest extends MediaRequestBase {
  file: { filename: string; contentType: string; data: Uint8Array };
  language?: string;
  prompt?: string;
  responseFormat?: string;
  temperature?: number;
  providerId?: string;
}

export async function executeTranscription(
  state: BexxState,
  req: TranscriptionRequest
): Promise<MediaTextResult | MediaFailure> {
  const targets = mediaTargets(state, "stt", req.model).filter(
    (t) => !req.providerId || t.provider.id === req.providerId
  );
  const attempts: Array<{ providerName: string; status: number; message: string }> = [];
  if (targets.length === 0) {
    return { ok: false, attempts: [{ providerName: "-", status: 404, message: `No speech-to-text provider serves model '${req.model}'.` }] };
  }

  for (const target of targets) {
    const { provider } = target;
    const key = mediaKey(provider);
    const proxy = req.proxy !== undefined ? req.proxy : await proxyFor(state, provider.id, req.apiKeyId);
    const started = Date.now();
    try {
      let build: { body: Buffer; contentType: string };
      let url: string;
      let accept = "application/json";
      if (provider.type === "elevenlabs") {
        build = multipart(
          { model_id: req.model, language_code: req.language, temperature: req.temperature !== undefined ? String(req.temperature) : undefined },
          [{ field: "file", ...req.file }]
        );
        url = `${base(provider)}/v1/speech-to-text`;
      } else {
        build = multipart(
          {
            model: req.model,
            language: req.language,
            prompt: req.prompt,
            response_format: req.responseFormat || "json",
            temperature: req.temperature !== undefined ? String(req.temperature) : undefined,
          },
          [{ field: "file", ...req.file }]
        );
        url = `${base(provider)}/v1/audio/transcriptions`;
      }
      if (req.responseFormat === "text" || req.responseFormat === "srt" || req.responseFormat === "vtt") {
        accept = "text/plain";
      }
      const res = await httpRequest(url, {
        method: "POST",
        headers: mediaHeaders(provider, key, { "content-type": build.contentType, accept }),
        body: build.body,
        timeoutMs: req.timeoutMs || 180000,
        proxy,
      });
      const latency = Date.now() - started;
      if (proxy) void markProxyResult(proxy.id, res.ok, latency);
      if (!res.ok) {
        const text = await res.text();
        attempts.push({ providerName: provider.name, status: res.status, message: text.slice(0, 300) });
        if (res.status === 429 || res.status >= 500) continue;
        break;
      }
      const contentType = pickContentType(res.headers, "application/json");
      if (contentType.includes("json")) {
        const parsed = await readJsonSafe(res);
        return {
          ok: true,
          providerId: provider.id,
          providerName: provider.name,
          status: res.status,
          json: parsed,
          contentType: "application/json",
        };
      }
      const text = await res.text();
      return {
        ok: true,
        providerId: provider.id,
        providerName: provider.name,
        status: res.status,
        json: { text },
        contentType: "application/json",
      };
    } catch (err: any) {
      if (proxy) void markProxyResult(proxy.id, false, Date.now() - started, { error: err?.message });
      attempts.push({ providerName: provider.name, status: 502, message: String(err?.message || err) });
    }
  }
  return { ok: false, attempts };
}

export async function testMediaProvider(
  provider: MediaProvider,
  timeoutMs = 15000,
  proxy?: ProxyEntry | null
): Promise<{ ok: boolean; status: number; message: string; latencyMs: number }> {
  const key = mediaKey(provider);
  const headers = mediaHeaders(provider, key, { accept: "application/json" });
  const path =
    provider.type === "elevenlabs"
      ? "/v1/models"
      : provider.type === "stability"
        ? "/v1/user/account"
        : provider.type === "gemini"
          ? "/v1beta/models"
          : "/v1/models";
  const started = Date.now();
  try {
    const res = await httpRequest(`${provider.baseUrl.replace(/\/+$/, "")}${path}`, {
      method: "GET",
      headers,
      timeoutMs,
      proxy: proxy || null,
    });
    await res.text();
    const latency = Date.now() - started;
    if (res.ok) return { ok: true, status: res.status, message: `Reachable. HTTP ${res.status}.`, latencyMs: latency };
    if (res.status === 401 || res.status === 403) {
      return { ok: false, status: res.status, message: `Reached the endpoint but credentials were rejected (HTTP ${res.status}).`, latencyMs: latency };
    }
    if (res.status === 404) {
      return { ok: true, status: res.status, message: "Host is reachable (no model listing at the probe path).", latencyMs: latency };
    }
    return { ok: false, status: res.status, message: `HTTP ${res.status} from ${path}.`, latencyMs: latency };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      message: String(err?.message || err),
      latencyMs: Date.now() - started,
    };
  }
}
