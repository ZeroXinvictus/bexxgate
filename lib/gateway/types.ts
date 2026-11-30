export interface GatewayContext {
  providerId: string;
  providerName: string;
  model: string;
  virtualModel?: string;
  apiKeyId?: string;
  clientKey?: string;
  clientIp: string;
  stream: boolean;
}

export interface GatewayOutcome {
  kind: "ok";
  status: number;
  headers: Record<string, string>;
  sse?: boolean;
  streamBody?: ReadableStream<Uint8Array> | NodeJS.ReadableStream;
  jsonBody?: string;
  usage: { promptTokens: number; completionTokens: number };
  latencyMs: number;
  fallbacks: number;
  providerId: string;
  providerName: string;
  model: string;
  costUsd: number;
}

export interface GatewayError extends Error {
  status: number;
  body: Record<string, any>;
}

export class GatewayHttpError extends Error implements GatewayError {
  status: number;
  body: Record<string, any>;
  constructor(status: number, body: Record<string, any>, message?: string) {
    super(message || "error");
    this.status = status;
    this.body = body;
  }
}

export function httpError(status: number, body: Record<string, any>): GatewayHttpError {
  return new GatewayHttpError(status, body);
}

export function isRetryable(status: number, aborted?: boolean, timedOut?: boolean): boolean {
  if (timedOut) return true;
  if (aborted) return false;
  if (status === 408 || status === 429 || status >= 500) return true;
  return false;
}
