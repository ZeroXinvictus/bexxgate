import crypto from "crypto";
import {
  BexxState,
  ApiKey,
  LogEntry,
  SCHEMA_VERSION,
  emptyState,
  stateFile,
  stateFileLock,
  ProviderAccount,
  ModelMapping,
} from "../types";
import { ensureStateShape } from "../auth/admin-store";
import { atomicReadJson, withFileLock, atomicWriteFile } from "./json-store";
let memory: BexxState | null = null;

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function normalize(raw: Partial<BexxState>): BexxState {
  const base = emptyState();
  const settings = { ...base.settings, ...(raw.settings || {}) };
  settings.logRetentionHours = clampNumber(settings.logRetentionHours, base.settings.logRetentionHours, 1, 8760);
  settings.requestTimeoutMs = clampNumber(settings.requestTimeoutMs, base.settings.requestTimeoutMs, 1000, 900000);
  settings.idleTimeoutMinutes = clampNumber(settings.idleTimeoutMinutes, base.settings.idleTimeoutMinutes, 0, 1440);
  settings.defaultLocale = settings.defaultLocale === "id" ? "id" : "en";
  settings.uiDensity = settings.uiDensity === "compact" ? "compact" : "comfortable";
  settings.instanceName = String(settings.instanceName || base.settings.instanceName).slice(0, 80);
  settings.timezone = String(settings.timezone || base.settings.timezone).slice(0, 80);
  const out: BexxState = {
    schemaVersion: SCHEMA_VERSION,
    providers: raw.providers || [],
    modelMap: raw.modelMap || [],
    apiKeys: (raw.apiKeys || []).map((key) => ({
      ...key,
      keyHash: key.keyHash || hashApiKey(key.key),
    })),
    logs: (raw.logs || []).map((entry) => {
      const clean = { ...(entry as LogEntry & { clientKey?: string }) };
      delete clean.clientKey;
      return clean;
    }),
    settings,
    admins: raw.admins || [],
    adminSessions: raw.adminSessions || [],
    lockouts: raw.lockouts || {},
    rateLimit: raw.rateLimit || {},
    proxyPools: raw.proxyPools || [],
    proxies: raw.proxies || [],
    proxyAssignments: raw.proxyAssignments || [],
    mediaProviders: raw.mediaProviders || [],
    prompts: raw.prompts || [],
    promptVersions: raw.promptVersions || [],
    promptBindings: raw.promptBindings || [],
    playgroundSessions: raw.playgroundSessions || [],
    testerRuns: raw.testerRuns || [],
    backupSettings: { ...base.backupSettings, ...(raw.backupSettings || {}) },
    backups: raw.backups || [],
    cliTools: raw.cliTools || [],
    maintenance: raw.maintenance || null,
  };
  ensureStateShape(out);
  return out;
}

export function hashApiKey(key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex");
}

export async function loadState(): Promise<BexxState> {
  if (memory) return memory;
  const raw = await atomicReadJson<Partial<BexxState>>(stateFile(), emptyState());
  memory = normalize(raw);
  pruneLogs(memory, memory.settings.logRetentionHours);
  if ((raw.schemaVersion || 0) !== SCHEMA_VERSION) {
    await atomicWriteFile(stateFile(), JSON.stringify(memory, null, 2)).catch(() => undefined);
  }
  return memory;
}

export async function saveState(state: BexxState): Promise<void> {
  memory = state;
  await atomicWriteFile(stateFile(), JSON.stringify(state, null, 2));
}

export async function updateState(
  mutate: (state: BexxState) => void | Promise<void>
): Promise<BexxState> {
  const lockFile = stateFileLock();
  return await withFileLock(lockFile, async () => {
    const state = await loadState();
    await mutate(state);
    await saveState(state);
    return state;
  });
}

export function getState(): BexxState | null {
  return memory;
}

export function isMaintenance(): boolean {
  return Boolean(memory?.maintenance?.active);
}

export function pruneLogs(state: BexxState, retentionHours: number) {
  if (retentionHours <= 0) return;
  const cutoff = Date.now() - retentionHours * 3600_000;
  if (state.logs.length > 5000) {
    state.logs = state.logs.slice(-2000);
  }
  state.logs = state.logs.filter((l) => l.ts >= cutoff);
}

export function addLog(state: BexxState, entry: LogEntry) {
  state.logs.push(entry);
  pruneLogs(state, state.settings.logRetentionHours);
}

export function findProvider(state: BexxState, id: string): ProviderAccount | undefined {
  return state.providers.find((p) => p.id === id);
}

export function findKey(state: BexxState, key: string): ApiKey | undefined {
  return state.apiKeys.find((k) => k.key === key);
}

export function findKeyById(state: BexxState, id: string): ApiKey | undefined {
  return state.apiKeys.find((k) => k.id === id);
}

export function resolveModel(state: BexxState, virtual: string): ModelMapping | undefined {
  return state.modelMap.find((m) => m.virtualModel === virtual && m.enabled);
}

export async function createApiKey(
  name: string,
  opts: {
    requestsLimit?: number;
    tokensLimit?: number;
    budgetLimitUsd?: number;
    allowedModels?: string[];
    rpm?: number;
    proxyPoolId?: string;
    proxyMode?: "inherit" | "pool" | "direct";
  }
): Promise<{ apiKey: ApiKey; raw: string }> {
  const raw = "bexx_" + crypto.randomBytes(20).toString("hex");
  const apiKey: ApiKey = {
    id: crypto.randomUUID(),
    name,
    key: raw,
    keyHash: hashApiKey(raw),
    createdAt: Date.now(),
    lastUsedAt: 0,
    requestsUsed: 0,
    requestsLimit: opts.requestsLimit ?? 0,
    tokensUsed: 0,
    tokensLimit: opts.tokensLimit ?? 0,
    budgetUsed: 0,
    budgetLimitUsd: opts.budgetLimitUsd ?? 0,
    allowedModels: opts.allowedModels ?? [],
    revoked: false,
    rpm: opts.rpm ?? 0,
    rpmWindow: {},
    proxyPoolId: opts.proxyPoolId,
    proxyMode: opts.proxyMode,
  };
  await updateState((s) => {
    s.apiKeys.push(apiKey);
  });
  return { apiKey, raw };
}
