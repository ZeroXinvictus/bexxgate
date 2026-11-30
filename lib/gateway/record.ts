import crypto from "crypto";
import { BexxState, LogEntry } from "../types";
import { updateState } from "../store/store";
import { recordKeyUsage } from "../auth/client";
import { markUsed } from "../router";
import { estimateCostUsd } from "../pricing";
import { loggerFor } from "../logger";

export interface RecordInput {
  model: string;
  virtualModel?: string;
  providerId: string;
  providerName: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  status: number;
  error?: string;
  stream: boolean;
  fallbacks: number;
  clientIp: string;
  apiKeyId?: string;
 apiKeyRaw?: string;
 mediaType?: string;
}

export async function recordRequest(input: RecordInput): Promise<void> {
  const costUsd = estimateCostUsd(input.model, input.promptTokens, input.completionTokens);
  const entry: LogEntry = {
    id: crypto.randomUUID(),
    ts: Date.now(),
    model: input.model,
    virtualModel: input.virtualModel,
    providerId: input.providerId,
    providerName: input.providerName,
    promptTokens: input.promptTokens,
    completionTokens: input.completionTokens,
    latencyMs: input.latencyMs,
    status: input.status,
    error: input.error,
    costUsd,
    stream: input.stream,
    fallbacks: input.fallbacks,
    clientIp: input.clientIp,
    apiKeyId: input.apiKeyId,
 mediaType: input.mediaType,
  };
  try {
    await updateState((state: BexxState) => {
      state.logs.push(entry);
      const retention = state.settings.logRetentionHours || 72;
      const cutoff = Date.now() - retention * 3600_000;
      if (state.logs.length > 8000) state.logs = state.logs.slice(-4000);
      state.logs = state.logs.filter((l) => l.ts >= cutoff);
      if (input.providerId) markUsed(state, input.providerId);
      if (input.apiKeyId) {
        const key = state.apiKeys.find((k) => k.id === input.apiKeyId);
        if (key) {
          recordKeyUsage(key, input.promptTokens + input.completionTokens, costUsd);
          input.apiKeyRaw = input.apiKeyRaw || key.key;
        }
      }
    });
    loggerFor("gateway").info("request recorded", {
    model: input.model,
    providerId: input.providerId,
    status: input.status,
    fallbacks: input.fallbacks,
    latencyMs: input.latencyMs,
    stream: input.stream,
    });
    } catch (err) {
    loggerFor("gateway").error("failed to persist request log", { model: input.model, error: String((err as Error).message || err) });
    }
}

export function recordRequestDetached(input: RecordInput) {
  recordRequest(input).catch(() => undefined);
}
