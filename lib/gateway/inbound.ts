import crypto from "crypto";
import { NextRequest } from "next/server";
import { loadState } from "../store/store";
import { authenticateClient, assertModelAllowed, clientIp } from "../auth/client";
import { GatewayHttpError } from "./types";
import { jsonResponse } from "../api/http";
import { recordRequestDetached } from "./record";
import { ApiKey, BexxState } from "../types";

export interface InboundAuth {
  state: BexxState;
  apiKey: ApiKey;
  apiKeyId: string;
  ip: string;
}

export async function authorizeInbound(req: NextRequest, model: string): Promise<InboundAuth | Response> {
  const state = await loadState();
  try {
    const auth = authenticateClient(req, state);
    assertModelAllowed(auth.apiKey, model);
    return { state, apiKey: auth.apiKey, apiKeyId: auth.apiKey.id, ip: clientIp(req) };
  } catch (err) {
    if (err instanceof GatewayHttpError) return jsonResponse(err.body, err.status);
    return jsonResponse(
      { error: { message: "Authentication failed.", type: "authentication_error", code: "auth_failed", param: null } },
      401
    );
  }
}

export function errorResponse(err: unknown): Response {
  if (err instanceof GatewayHttpError) return jsonResponse(err.body, err.status);
  const message = (err as any)?.message || "Unexpected gateway failure.";
  return jsonResponse({ error: { message, type: "server_error", code: "internal_error", param: null } }, 500);
}

export function requestId(): string {
  return "req_" + crypto.randomBytes(12).toString("hex");
}

export function recordInbound(
  auth: InboundAuth,
  input: {
    model: string;
    virtualModel?: string;
    providerId: string;
    providerName: string;
    promptTokens: number;
    completionTokens: number;
    stream: boolean;
    fallbacks: number;
    startedAt: number;
    status: number;
    error?: string;
    mediaType?: string;
  }
): void {
  recordRequestDetached({
    model: input.model,
    virtualModel: input.virtualModel,
    providerId: input.providerId,
    providerName: input.providerName,
    promptTokens: input.promptTokens,
    completionTokens: input.completionTokens,
    latencyMs: Date.now() - input.startedAt,
    status: input.status,
    error: input.error,
    stream: input.stream,
    fallbacks: input.fallbacks,
    clientIp: auth.ip,
    apiKeyId: auth.apiKeyId,
    apiKeyRaw: auth.apiKey.key,
    mediaType: input.mediaType,
  });
}

export function sseResponse(stream: ReadableStream<Uint8Array>, headers: Record<string, string> = {}): Response {
  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
      ...headers,
    },
  });
}

export class SseWriter {
  private encoder = new TextEncoder();
  constructor(private controller: ReadableStreamDefaultController<Uint8Array>) {}
  event(name: string, data: unknown): void {
    this.controller.enqueue(this.encoder.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`));
  }
  raw(chunk: string): void {
    this.controller.enqueue(this.encoder.encode(chunk));
  }
  close(): void {
    try {
      this.controller.close();
    } catch {
      undefined;
    }
  }
}
