import { ProviderAccount, ProxyEntry } from "../types";
import { ChatBody } from "../translate/chat-out";
import { translateOut } from "../translate";
import { providerEndpoint, providerHeaders } from "./endpoints";
import { anthropicToOaiChunk } from "../translate/chat-in";
import { geminiToOaiChunk } from "../translate/chat-in";
import { SSEParser, sseEvent, sseDone } from "../translate/sse";
import { loggerFor } from "../logger";
import { httpRequest } from "../net/http";

export interface Usage {
  promptTokens: number;
  completionTokens: number;
}

export interface StreamHandle {
  stream: ReadableStream<Uint8Array>;
  usage: Promise<Usage>;
}

export interface UpstreamOk {
  ok: true;
  status: number;
  stream?: StreamHandle;
  json?: any;
  rawText?: string;
}

export interface UpstreamError {
  ok: false;
  status: number;
  message: string;
  retryAfterMs?: number;
}

export type UpstreamResult = UpstreamOk | UpstreamError;

function timeoutSignal(ms: number, outer?: AbortSignal) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error("timeout")), ms);
  const onAbort = () => ctrl.abort(outer?.reason);
  if (outer) {
    if (outer.aborted) ctrl.abort(outer.reason);
    else outer.addEventListener("abort", onAbort, { once: true });
  }
  return {
    signal: ctrl.signal,
    dispose: () => {
      clearTimeout(timer);
      if (outer) outer.removeEventListener("abort", onAbort);
    },
    timedOut: () => ctrl.signal.aborted && ctrl.signal.reason?.message === "timeout",
  };
}

export async function callProvider(
  provider: ProviderAccount,
  apiKey: string,
  body: ChatBody,
  model: string,
  timeoutMs: number,
  outerSignal?: AbortSignal,
 proxy?: ProxyEntry | null
): Promise<UpstreamResult> {
  const { path, payload } = translateOut(provider, body, model);
  const url = providerEndpoint(provider, path);
  const t = timeoutSignal(timeoutMs, outerSignal);
  const headers = providerHeaders(provider, apiKey, {
    accept: body.stream ? "text/event-stream" : "application/json",
  });
  if (body.stream) headers["accept"] = "text/event-stream";

  let res: Response;
  try {
    res = await httpRequest(url, {
 method: "POST",
 headers,
 body: JSON.stringify(payload),
 signal: t.signal,
 proxy: proxy || null,
 timeoutMs,
 });
  } catch (err: any) {
    t.dispose();
    const timedOut = t.timedOut();
    loggerFor("provider").warn("provider transport failure", {
      providerId: provider.id,
      providerName: provider.name,
      model,
      timedOut,
      error: String(err?.message || err),
    });
    return {
      ok: false,
      status: timedOut ? 504 : 502,
      message: timedOut ? `Provider timed out after ${timeoutMs}ms` : err?.message || "network failure",
    };
  }

  if (!res.ok) {
    const text = await safeText(res);
    t.dispose();
    const retryAfter = Number(res.headers.get("retry-after") || 0) * 1000 || undefined;
    return { ok: false, status: res.status, message: text.slice(0, 500) || `HTTP ${res.status}`, retryAfterMs: retryAfter };
  }

  if (body.stream) {
    const handle = buildStream(provider, model, res, t);
    return { ok: true, status: res.status, stream: handle };
  }

  let rawText = "";
  try {
    rawText = await res.text();
  } catch (err: any) {
    t.dispose();
    return { ok: false, status: 502, message: err?.message || "body read failure" };
  }
  t.dispose();

  let json: any = null;
  try {
    json = JSON.parse(rawText);
  } catch {
 loggerFor("provider").warn("provider returned non-JSON body", {
 providerId: provider.id,
 providerName: provider.name,
 model,
 preview: rawText.slice(0, 200),
 });
    return { ok: false, status: 502, message: `Provider returned non-JSON: ${rawText.slice(0, 200)}` };
  }
  return { ok: true, status: res.status, json, rawText };
}

async function safeText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return "";
  }
}

function buildStream(provider: ProviderAccount, model: string, res: Response, t: ReturnType<typeof timeoutSignal>): StreamHandle {
  let resolveUsage: (u: Usage) => void;
  const usagePromise = new Promise<Usage>((resolve) => {
    resolveUsage = resolve;
  });
  const usage: Usage = { promptTokens: 0, completionTokens: 0 };
  const parser = new SSEParser();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = res.body?.getReader();
      if (!reader) {
        controller.enqueue(encoder.encode(sseDone()));
        controller.close();
        resolveUsage(usage);
        t.dispose();
        return;
      }
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const evts = parser.push(value);
          for (const evt of evts) {
            const encoded = transformEvent(provider, model, evt, usage);
            if (encoded) controller.enqueue(encoder.encode(encoded));
          }
        }
        for (const evt of parser.flush()) {
          const encoded = transformEvent(provider, model, evt, usage);
          if (encoded) controller.enqueue(encoder.encode(encoded));
        }
        controller.enqueue(encoder.encode(sseDone()));
      } catch (err: any) {
        controller.enqueue(encoder.encode(sseEvent(JSON.stringify({ error: { message: err?.message || "upstream stream failure", type: "provider_error" } }))));
      } finally {
        t.dispose();
        resolveUsage(usage);
        try {
          controller.close();
        } catch {}
      }
    },
    cancel() {
      t.dispose();
      resolveUsage(usage);
    },
  });

  return { stream, usage: usagePromise };
}

function transformEvent(
  provider: ProviderAccount,
  model: string,
  evt: { event?: string; data: string },
  usage: Usage
): string | null {
  const data = evt.data;
  if (!data || data === "[DONE]") return data === "[DONE]" ? sseDone() : null;

  if (provider.type === "anthropic") {
    let parsed: any;
    try {
      parsed = JSON.parse(data);
    } catch {
      return null;
    }
    if (parsed.type === "message_start" && parsed.message?.usage) {
      usage.promptTokens = parsed.message.usage.input_tokens || 0;
    }
    if (parsed.type === "message_delta" && parsed.usage) {
      usage.completionTokens = parsed.usage.output_tokens || 0;
    }
    const chunk = anthropicToOaiChunk(parsed, model);
    return chunk ? sseEvent(JSON.stringify(chunk)) : null;
  }

  if (provider.type === "gemini") {
    let parsed: any;
    try {
      parsed = JSON.parse(data);
    } catch {
      return null;
    }
    if (parsed.usageMetadata) {
      usage.promptTokens = parsed.usageMetadata.promptTokenCount || usage.promptTokens;
      usage.completionTokens = parsed.usageMetadata.candidatesTokenCount || usage.completionTokens;
    }
    const chunk = geminiToOaiChunk(parsed, model);
    return chunk ? sseEvent(JSON.stringify(chunk)) : null;
  }

  try {
    const parsed = JSON.parse(data);
    if (parsed.usage) {
      usage.promptTokens = parsed.usage.prompt_tokens || usage.promptTokens;
      usage.completionTokens = parsed.usage.completion_tokens || usage.completionTokens;
    }
  } catch {}
  return sseEvent(data);
}
