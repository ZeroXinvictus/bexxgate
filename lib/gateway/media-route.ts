import { NextRequest } from "next/server";
import { loadState } from "../store/store";
import { authenticateClient, assertModelAllowed, clientIp } from "../auth/client";
import { GatewayHttpError } from "./types";
import { jsonResponse, handleOptions } from "../api/http";
import { recordRequestDetached } from "./record";
import { BexxState, ApiKey } from "../types";

export interface MediaAuthContext {
  state: BexxState;
  apiKey: ApiKey;
  apiKeyId: string;
  ip: string;
}

export async function mediaAuth(req: NextRequest, model: string): Promise<MediaAuthContext | Response> {
  const state = await loadState();
  try {
    const auth = authenticateClient(req, state);
    assertModelAllowed(auth.apiKey, model);
    return { state, apiKey: auth.apiKey, apiKeyId: auth.apiKey.id, ip: clientIp(req) };
  } catch (err) {
    if (err instanceof GatewayHttpError) return jsonResponse(err.body, err.status);
    return mediaError(401, "Authentication failed.", "auth_failed", "authentication_error");
  }
}

export function mediaError(
  status: number,
  message: string,
  code: string,
  type = "invalid_request_error",
  extra: Record<string, unknown> = {}
): Response {
  return jsonResponse({ error: { message, type, code, param: null, ...extra } }, status);
}

export function recordMedia(
  ctx: MediaAuthContext,
  input: {
    model: string;
    providerId: string;
    providerName: string;
    mediaType: string;
    status: number;
    startedAt: number;
    error?: string;
  }
): void {
  recordRequestDetached({
    model: input.model,
    virtualModel: input.model,
    providerId: input.providerId,
    providerName: input.providerName,
    promptTokens: 0,
    completionTokens: 0,
    latencyMs: Date.now() - input.startedAt,
    status: input.status,
    error: input.error,
    stream: false,
    fallbacks: 0,
    clientIp: ctx.ip,
    apiKeyId: ctx.apiKeyId,
    apiKeyRaw: ctx.apiKey.key,
    mediaType: input.mediaType,
  });
}

export function preflight(allowed: string[]): Response {
  return handleOptions(allowed);
}
