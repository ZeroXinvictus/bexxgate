import { loggerFor } from "../logger";
import { BexxState, ProviderAccount } from "../types";
import { ChatBody } from "../translate/chat-out";
import { buildPlan, markCooldown } from "../router";
import { decryptSecret } from "../encrypt";
import { callProvider, UpstreamError } from "../providers/send";
import { normalizeNonStream, normalizeUsage } from "../translate";
import { httpError } from "./types";
import { noModelsError } from "../errors";
import { resolveProxy, markProxyResult } from "../net/proxy";
import { ProxyEntry } from "../types";
import { applyPromptBindings } from "../prompts/apply";

export interface ChatExecution {
  mode: "json" | "stream";
  status: number;
  headers: Record<string, string>;
  json?: any;
  stream?: ReadableStream<Uint8Array>;
  usagePromise?: Promise<{ promptTokens: number; completionTokens: number }>;
  meta: {
    providerId: string;
    providerName: string;
    model: string;
    virtualModel: string;
    fallbacks: number;
    startedAt: number;
  };
}

interface AttemptLog {
  providerId: string;
  providerName: string;
  status: number;
  message: string;
}

export interface ExecuteContext {
 apiKeyId?: string;
 proxyFor?: (providerId: string, apiKeyId?: string) => ProxyEntry | null;
 systemPrompt?: string;
}

export async function executeChat(
 state: BexxState,
 body: ChatBody,
 timeoutMs: number,
 abortSignal?: AbortSignal,
 ctx?: ExecuteContext
): Promise<ChatExecution> {
 const virtualModel = body.model;
 const bound = applyPromptBindings(state, body, { model: virtualModel, apiKeyId: ctx?.apiKeyId });
 if (ctx?.systemPrompt && !bound.messages.some((m: any) => m.role === "system")) {
 bound.messages = [{ role: "system", content: ctx.systemPrompt }, ...bound.messages];
 }
 body = bound;
  const plan = buildPlan(state, virtualModel);
  if (!plan.mapping && plan.steps.length === 0) {
  const routerLog = loggerFor("router");
  routerLog.info("no lanes available for model", { model: virtualModel });
    const e = noModelsError(virtualModel);
    throw httpError(e.status, e.body);
  }
  if (plan.steps.length === 0) {
  loggerFor("router").warn("all lanes disabled or cooling", { model: virtualModel });
    throw httpError(503, {
      error: {
        message: `No provider is currently available for model '${virtualModel}'. All candidates are disabled, cooling down, or missing credentials.`,
        type: "provider_unavailable",
        code: "no_candidates",
        param: null,
      },
    });
  }

  const attempts: AttemptLog[] = [];
  const startedAt = Date.now();

  for (let i = 0; i < plan.steps.length; i++) {
    const step = plan.steps[i];
    const provider = step.provider;
    const apiKey = safeDecrypt(provider);
    const model = step.model || provider.modelIds[0];

    const proxy = ctx?.proxyFor
 ? ctx.proxyFor(provider.id, ctx?.apiKeyId)
 : resolveProxy(state, { providerId: provider.id, apiKeyId: ctx?.apiKeyId });
 const attemptStarted = Date.now();
 const result = await callProvider(provider, apiKey, body, model, timeoutMs, abortSignal, proxy);
 if (proxy) {
 void markProxyResult(proxy.id, result.ok, Date.now() - attemptStarted, {
 error: result.ok ? undefined : (result as UpstreamError).message,
 });
 }

    if (!result.ok) {
      const failure = result as UpstreamError;
      loggerFor("provider").warn("lane failed, trying next", { providerId: provider.id, providerName: provider.name, status: failure.status, virtualModel });
      attempts.push({
        providerId: provider.id,
        providerName: provider.name,
        status: failure.status,
        message: failure.message,
      });

      if (failure.status === 429) {
        markCooldown(state, provider.id, failure.retryAfterMs || 60000);
        continue;
      }
      if (failure.status >= 500 || failure.status === 408 || failure.status === 504) {
        markCooldown(state, provider.id, 30000);
        continue;
      }
      if (failure.status === 401 || failure.status === 403) {
        markCooldown(state, provider.id, 5 * 60000);
        continue;
      }
      if (failure.status === 404) {
        continue;
      }
      throw httpError(400, {
        error: {
          message: `Provider ${provider.name} rejected the request: ${failure.message}`,
          type: "invalid_request_error",
          code: "provider_rejected",
          param: null,
          attempts,
        },
      });
    }

    if (body.stream && result.stream) {
      return {
        mode: "stream",
        status: 200,
        headers: sseHeaders(),
        stream: result.stream.stream,
        usagePromise: result.stream.usage,
        meta: {
          providerId: provider.id,
          providerName: provider.name,
          model,
          virtualModel,
          fallbacks: i,
          startedAt,
        },
      };
    }

    const normalized = normalizeNonStream(provider, result.json, model);
    const usage = normalizeUsage(provider, result.json);
    return {
      mode: "json",
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8" },
      json: normalized,
      usagePromise: Promise.resolve(usage),
      meta: {
        providerId: provider.id,
        providerName: provider.name,
        model,
        virtualModel,
        fallbacks: i,
        startedAt,
      },
    };
  }

  throw httpError(502, {
    error: {
      message: `All ${attempts.length} provider attempt(s) failed for model '${virtualModel}'.`,
      type: "provider_error",
      code: "all_providers_failed",
      param: null,
      attempts,
    },
  });
}

function safeDecrypt(p: ProviderAccount): string {
  try {
    return decryptSecret(p.apiKeyEnc);
  } catch {
    return "";
  }
}

export function sseHeaders(): Record<string, string> {
  return {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
    "x-accel-buffering": "no",
  };
}
