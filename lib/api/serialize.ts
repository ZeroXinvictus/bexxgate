import { ProviderAccount, ApiKey } from "../types";
import { decryptSecret } from "../encrypt";

export function serializeProvider(p: ProviderAccount) {
  return {
    id: p.id,
    name: p.name,
    type: p.type,
    baseUrl: p.baseUrl,
    headers: p.headers,
    modelIds: p.modelIds,
    enabled: p.enabled,
    cooldownUntil: p.cooldownUntil,
    coolingDown: p.cooldownUntil > Date.now(),
    createdAt: p.createdAt,
    lastTestAt: p.lastTestAt || null,
    lastTestOk: typeof p.lastTestOk === "boolean" ? p.lastTestOk : null,
    keyMasked: maskStoredKey(p.apiKeyEnc),
    keyPresent: hasKey(p.apiKeyEnc),
  };
}

function hasKey(enc: string): boolean {
  if (!enc) return false;
  try {
    return decryptSecret(enc).length > 0;
  } catch {
    return false;
  }
}

export function maskStoredKey(enc: string): string {
  if (!enc) return "not set";
  let plain = "";
  try {
    plain = decryptSecret(enc);
  } catch {
    return "unreadable";
  }
  if (plain.length <= 8) return "****";
  return plain.slice(0, 4) + " ... " + plain.slice(-4);
}

export function serializeKey(k: ApiKey) {
  return {
    id: k.id,
    name: k.name,
    masked: k.key.slice(0, 8) + "..." + k.key.slice(-4),
    createdAt: k.createdAt,
    lastUsedAt: k.lastUsedAt,
    requestsUsed: k.requestsUsed,
    requestsLimit: k.requestsLimit,
    tokensUsed: k.tokensUsed,
    tokensLimit: k.tokensLimit,
    budgetUsed: Number(k.budgetUsed.toFixed(6)),
    budgetLimitUsd: k.budgetLimitUsd,
    allowedModels: k.allowedModels,
    revoked: k.revoked,
    rpm: k.rpm,
  };
}

export function serializeProxyEntry(entry: import("../types").ProxyEntry) {
 return {
 id: entry.id,
 poolId: entry.poolId,
 label: entry.label,
 protocol: entry.protocol,
 host: entry.host,
 port: entry.port,
 hasAuth: Boolean(entry.usernameEnc),
 enabled: entry.enabled,
 cooldownUntil: entry.cooldownUntil,
 coolingDown: entry.cooldownUntil > Date.now(),
 lastLatencyMs: entry.lastLatencyMs ?? null,
 lastExitIp: entry.lastExitIp ?? null,
 lastCountry: entry.lastCountry ?? null,
 lastCheckedAt: entry.lastCheckedAt ?? null,
 lastOk: typeof entry.lastOk === "boolean" ? entry.lastOk : null,
 lastError: entry.lastError ?? null,
 requests: entry.requests,
 success: entry.success,
 failed: entry.failed,
 successRate: entry.requests === 0 ? null : Math.round((entry.success / entry.requests) * 1000) / 10,
 lastUsedAt: entry.lastUsedAt,
 createdAt: entry.createdAt,
 };
}

export function serializeProxyPool(pool: import("../types").ProxyPool, total: number, usable: number) {
 return {
 id: pool.id,
 name: pool.name,
 strategy: pool.strategy,
 enabled: pool.enabled,
 cursor: pool.cursor,
 total,
 usable,
 createdAt: pool.createdAt,
 };
}

export function serializeMediaProvider(provider: import("../types").MediaProvider) {
 return {
 id: provider.id,
 name: provider.name,
 category: provider.category,
 type: provider.type,
 baseUrl: provider.baseUrl,
 models: provider.models,
 enabled: provider.enabled,
 createdAt: provider.createdAt,
 lastTestAt: provider.lastTestAt ?? null,
 lastTestOk: typeof provider.lastTestOk === "boolean" ? provider.lastTestOk : null,
 proxyPoolId: provider.proxyPoolId ?? null,
 proxyMode: provider.proxyMode ?? "inherit",
 keyMasked: maskStoredKey(provider.apiKeyEnc),
 keyPresent: hasKey(provider.apiKeyEnc),
 };
}

export function serializePrompt(prompt: import("../types").Prompt, currentContent: string | null) {
 return {
 id: prompt.id,
 name: prompt.name,
 description: prompt.description,
 tags: prompt.tags,
 enabled: prompt.enabled,
 currentVersion: prompt.currentVersion,
 currentContent: currentContent ?? "",
 createdAt: prompt.createdAt,
 updatedAt: prompt.updatedAt,
 };
}

export function serializeBackup(record: import("../types").BackupRecord) {
 return {
 id: record.id,
 file: record.file,
 createdAt: record.createdAt,
 size: record.size,
 checksum: record.checksum,
 encrypted: record.encrypted,
 collections: record.collections,
 };
}
