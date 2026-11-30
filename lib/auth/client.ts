import { NextRequest } from "next/server";
import { BexxState, ApiKey } from "../types";
import { httpError } from "../gateway/types";
import { unauthorizedError, rateLimitError, forbiddenError } from "../errors";
import { loggerFor } from "../logger";

export function readBearer(req: NextRequest): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  const xKey = req.headers.get("x-api-key");
  if (xKey) return xKey.trim();
  return null;
}

export function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

export interface ClientAuth {
  apiKey: ApiKey;
  keyId: string;
}

const rpmBuckets = new Map<string, { window: number; count: number }>();

function consumeRateLimit(apiKey: ApiKey) {
  if (!apiKey.rpm || apiKey.rpm <= 0) return;
  const window = Math.floor(Date.now() / 60000);
  const bucket = rpmBuckets.get(apiKey.id);
  if (!bucket || bucket.window !== window) {
    if (rpmBuckets.size > 2000) {
      for (const [id, entry] of rpmBuckets) {
        if (entry.window < window - 5) rpmBuckets.delete(id);
      }
    }
    rpmBuckets.set(apiKey.id, { window, count: 1 });
    return;
  }
  if (bucket.count >= apiKey.rpm) {
    const e = rateLimitError(`Rate limit of ${apiKey.rpm} requests per minute exceeded.`);
    throw httpError(e.status, e.body);
  }
  bucket.count += 1;
}

export function authenticateClient(req: NextRequest, state: BexxState): ClientAuth {
  const token = readBearer(req);
  if (!token) {
    loggerFor("gateway").warn("client key missing", { ip: clientIp(req) });
    const e = unauthorizedError("Missing API key. Send Authorization: Bearer <key>.");
    throw httpError(e.status, e.body);
  }
  const apiKey = state.apiKeys.find((k) => k.key === token);
  if (!apiKey || apiKey.revoked) {
    loggerFor("gateway").warn("client key rejected", { ip: clientIp(req), revoked: !!apiKey?.revoked });
    const e = unauthorizedError();
    throw httpError(e.status, e.body);
  }
  const now = Date.now();
  if (apiKey.requestsLimit > 0 && apiKey.requestsUsed >= apiKey.requestsLimit) {
    loggerFor("gateway").warn("client key request quota exhausted", { keyId: apiKey.id });
    const e = rateLimitError("Request quota for this key is exhausted.");
    throw httpError(e.status, e.body);
  }
  if (apiKey.tokensLimit > 0 && apiKey.tokensUsed >= apiKey.tokensLimit) {
    loggerFor("gateway").warn("client key token quota exhausted", { keyId: apiKey.id });
    const e = rateLimitError("Token quota for this key is exhausted.");
    throw httpError(e.status, e.body);
  }
  if (apiKey.budgetLimitUsd > 0 && apiKey.budgetUsed >= apiKey.budgetLimitUsd) {
    loggerFor("gateway").warn("client key budget exhausted", { keyId: apiKey.id });
    const e = rateLimitError("Budget for this key is exhausted.");
    throw httpError(e.status, e.body);
  }
  if (apiKey.rpm > 0) {
    const windowKey = String(Math.floor(now / 60000));
    const persisted = apiKey.rpmWindow?.[windowKey] || 0;
    if (persisted >= apiKey.rpm) {
      loggerFor("gateway").warn("client key rate limited", { keyId: apiKey.id, rpm: apiKey.rpm });
      const e = rateLimitError(`Rate limit of ${apiKey.rpm} requests per minute exceeded.`);
      throw httpError(e.status, e.body);
    }
    consumeRateLimit(apiKey);
  }
  return { apiKey, keyId: apiKey.id };
}

export function assertModelAllowed(apiKey: ApiKey, model: string) {
  if (!apiKey.allowedModels || apiKey.allowedModels.length === 0) return;
  if (!apiKey.allowedModels.includes(model)) {
    const e = forbiddenError(`Model '${model}' is not in this key's allowlist.`);
    throw httpError(e.status, e.body);
  }
}

export function recordKeyUsage(apiKey: ApiKey, tokens: number, cost: number) {
  const now = Date.now();
  apiKey.requestsUsed += 1;
  apiKey.tokensUsed += tokens;
  apiKey.budgetUsed += cost;
  apiKey.lastUsedAt = now;
  if (apiKey.rpm > 0) {
    const windowKey = String(Math.floor(now / 60000));
    apiKey.rpmWindow = apiKey.rpmWindow || {};
    apiKey.rpmWindow[windowKey] = (apiKey.rpmWindow[windowKey] || 0) + 1;
    for (const k of Object.keys(apiKey.rpmWindow)) {
      if (Math.abs(Number(k) - Number(windowKey)) > 5) delete apiKey.rpmWindow[k];
    }
  }
}
