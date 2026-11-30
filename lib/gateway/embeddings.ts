import { BexxState, ProviderAccount } from "../types";
import { decryptSecret } from "../encrypt";
import { providerEndpoint, providerHeaders } from "../providers/endpoints";
import { oaiToGeminiEmbeddings, geminiToOaiEmbeddings } from "../translate/embeddings";
import { httpError } from "./types";

export interface EmbeddingsInput {
  model: string;
  input: string | string[];
  dimensions?: number;
}

export interface EmbeddingsResult {
  providerId: string;
  providerName: string;
  model: string;
  json: any;
}

export async function executeEmbeddings(
  state: BexxState,
  input: EmbeddingsInput,
  timeoutMs: number
): Promise<EmbeddingsResult> {
  const mapping = state.modelMap.find((m) => m.virtualModel === input.model && m.enabled);

  const candidates: Array<{ provider: ProviderAccount; model: string }> = [];
  if (mapping) {
    for (const pp of mapping.providers) {
      const p = state.providers.find((x) => x.id === pp.providerId);
      if (!p || !p.enabled) continue;
      if (p.type === "anthropic") continue;
      const model = pp.modelIds[0] || p.modelIds[0] || input.model;
      candidates.push({ provider: p, model });
    }
  }
  for (const p of state.providers) {
    if (!p.enabled || p.type === "anthropic") continue;
    if (p.modelIds.includes(input.model)) candidates.push({ provider: p, model: input.model });
  }

  if (candidates.length === 0) {
    throw httpError(404, {
      error: {
        message: `No embedding-capable provider exposes model '${input.model}'.`,
        type: "invalid_request_error",
        code: "model_not_found",
        param: "model",
      },
    });
  }

  const failures: Array<{ provider: string; status: number; message: string }> = [];

  for (const cand of candidates) {
    const { provider, model } = cand;
    const apiKey = (() => {
      try {
        return decryptSecret(provider.apiKeyEnc);
      } catch {
        return "";
      }
    })();

    let path: string;
    let payload: any;
    if (provider.type === "gemini") {
      const t = oaiToGeminiEmbeddings({ model, input: input.input } as any, model);
      path = t.path;
      payload = t.payload;
    } else {
      path = "/v1/embeddings";
      payload = { model, input: input.input, ...(input.dimensions ? { dimensions: input.dimensions } : {}) };
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(providerEndpoint(provider, path), {
        method: "POST",
        headers: providerHeaders(provider, apiKey, { accept: "application/json" }),
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      const text = await res.text();
      if (!res.ok) {
        failures.push({ provider: provider.name, status: res.status, message: text.slice(0, 300) });
        if (res.status === 429 || res.status >= 500) continue;
        throw httpError(400, {
          error: {
            message: `Provider ${provider.name} rejected the embeddings request: ${text.slice(0, 300)}`,
            type: "invalid_request_error",
            code: "provider_rejected",
            param: null,
          },
        });
      }
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        failures.push({ provider: provider.name, status: 502, message: "non-JSON response" });
        continue;
      }
      const normalized =
        provider.type === "gemini" ? geminiToOaiEmbeddings(json, model) : json;
      if (normalized && normalized.data) {
        normalized.model = model;
        normalized.object = "list";
      }
      return { providerId: provider.id, providerName: provider.name, model, json: normalized };
    } catch (err: any) {
      clearTimeout(timer);
      if (err?.body) throw err;
      failures.push({ provider: provider.name, status: 502, message: err?.message || "network failure" });
    }
  }

  throw httpError(502, {
    error: {
      message: "All embedding provider attempts failed.",
      type: "provider_error",
      code: "all_providers_failed",
      param: null,
      attempts: failures,
    },
  });
}
