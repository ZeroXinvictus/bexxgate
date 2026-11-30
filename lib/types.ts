import path from "path";
import { getConfig } from "./config";

export const SCHEMA_VERSION = 3;

export type ProviderType = "openai" | "anthropic" | "gemini" | "custom";
export type LocaleCode = "en" | "id";

export interface ProviderAccount {
  id: string;
  name: string;
  type: ProviderType;
  baseUrl: string;
  apiKeyEnc: string;
  headers: Record<string, string>;
  modelIds: string[];
  models: Record<string, { context: number; promptPrice: number; completionPrice: number }>;
  enabled: boolean;
  cooldownUntil: number;
  roundRobinIndex: number;
  leastUsed: number;
  lastUsedAt: number;
  createdAt: number;
  lastTestAt?: number;
  lastTestOk?: boolean;
  proxyPoolId?: string;
  proxyMode?: "inherit" | "pool" | "direct";
}

export interface ProviderPriority {
  providerId: string;
  modelIds: string[];
  weight: number;
}

export interface ModelMapping {
  virtualModel: string;
  providers: ProviderPriority[];
  strategy: "priority" | "round-robin" | "least-used";
  enabled: boolean;
  cursor?: number;
  systemPromptId?: string;
}

export interface ApiKey {
  id: string;
  name: string;
  key: string;
  keyHash?: string;
  createdAt: number;
  lastUsedAt: number;
  requestsUsed: number;
  requestsLimit: number;
  tokensUsed: number;
  tokensLimit: number;
  budgetUsed: number;
  budgetLimitUsd: number;
  allowedModels: string[];
  revoked: boolean;
  rpm: number;
  rpmWindow: Record<string, number>;
  proxyPoolId?: string;
  proxyMode?: "inherit" | "pool" | "direct";
}

export interface LogEntry {
  id: string;
  ts: number;
  model: string;
  virtualModel?: string;
  providerId: string;
  providerName: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  status: number;
  error?: string;
  costUsd: number;
  stream: boolean;
  fallbacks: number;
  clientIp: string;
  apiKeyId?: string;
  proxyId?: string;
  proxyLabel?: string;
  mediaType?: string;
  requestId?: string;
  demo?: boolean;
}

export interface BexxSettings {
  logRetentionHours: number;
  defaultStrategy: "priority" | "round-robin" | "least-used";
  fallbackOn429: boolean;
  fallbackOn5xx: boolean;
  requestTimeoutMs: number;
  publicBaseUrl: string;
  defaultLocale: LocaleCode;
  instanceName: string;
  timezone: string;
  idleTimeoutMinutes: number;
  uiDensity: "comfortable" | "compact";
  reduceMotion: boolean;
  showNavDescriptions: boolean;
}

export type ProxyProtocol = "http" | "https" | "socks5";

export interface ProxyEntry {
  id: string;
  poolId: string;
  label: string;
  protocol: ProxyProtocol;
  host: string;
  port: number;
  usernameEnc?: string;
  passwordEnc?: string;
  enabled: boolean;
  cooldownUntil: number;
  lastLatencyMs?: number;
  lastExitIp?: string;
  lastCountry?: string;
  lastCheckedAt?: number;
  lastOk?: boolean;
  lastError?: string;
  consecutiveFailures?: number;
  requests: number;
  success: number;
  failed: number;
  lastUsedAt: number;
  createdAt: number;
}

export interface ProxyPool {
  id: string;
  name: string;
  strategy: "round-robin" | "random" | "least-latency" | "sticky";
  enabled: boolean;
  cursor: number;
  createdAt: number;
}

export interface ProxyAssignment {
  id: string;
  scope: "global" | "provider" | "key";
  targetId?: string;
  poolId: string | null;
  mode: "pool" | "direct";
}

export type MediaCategory = "image" | "tts" | "stt" | "embeddings" | "video";
export type MediaProviderType = "openai" | "gemini" | "elevenlabs" | "stability" | "custom";

export interface MediaProvider {
  id: string;
  name: string;
  category: MediaCategory;
  type: MediaProviderType;
  baseUrl: string;
  apiKeyEnc: string;
  headers: Record<string, string>;
  models: string[];
  enabled: boolean;
  createdAt: number;
  lastTestAt?: number;
  lastTestOk?: boolean;
  proxyPoolId?: string;
  proxyMode?: "inherit" | "pool" | "direct";
}

export interface Prompt {
  id: string;
  name: string;
  description: string;
  tags: string[];
  enabled: boolean;
  currentVersion: number;
  createdAt: number;
  updatedAt: number;
}

export interface PromptVersion {
  id: string;
  promptId: string;
  version: number;
  content: string;
  createdAt: number;
  note?: string;
}

export interface PromptBinding {
  id: string;
  promptId: string;
  scope: "global" | "combo" | "key" | "model";
  targetId: string;
  mode: "prepend" | "append" | "replace" | "if-missing";
  priority: number;
  enabled: boolean;
}

export interface PlaygroundMessage {
  id: string;
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  images?: string[];
  toolCalls?: unknown[];
  toolCallId?: string;
  createdAt: number;
  meta?: Record<string, unknown>;
}

export interface PlaygroundSession {
  id: string;
  name: string;
  model: string;
  apiKeyId?: string;
  systemPrompt: string;
  params: {
    temperature: number;
    topP: number;
    maxTokens: number;
    stop: string[];
    seed?: number;
    stream: boolean;
  };
  messages: PlaygroundMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface TesterRun {
  id: string;
  kind: "connection" | "capabilities" | "batch" | "load";
  createdAt: number;
  summary: Record<string, unknown>;
  rows: Array<Record<string, unknown>>;
}

export interface BackupSettings {
  enabled: boolean;
  schedule: "daily" | "weekly";
  hour: number;
  retention: number;
  includeLogs: boolean;
  includeSessions: boolean;
  encrypt: boolean;
  lastRunAt?: number;
  nextRunAt?: number;
}

export interface BackupRecord {
  id: string;
  file: string;
  createdAt: number;
  size: number;
  checksum: string;
  encrypted: boolean;
  collections: Record<string, number>;
}

export interface CliCustomTool {
  id: string;
  name: string;
  description: string;
  docsUrl: string;
  apiShape: string;
  configPath: string;
  configFormat: string;
  snippet: string;
  install: Record<string, string>;
  createdAt: number;
}

export interface BexxState {
  schemaVersion: number;
  providers: ProviderAccount[];
  modelMap: ModelMapping[];
  apiKeys: ApiKey[];
  logs: LogEntry[];
  settings: BexxSettings;
  admins: import("./auth/password").AdminUser[];
  adminSessions: import("./auth/password").AdminSession[];
  lockouts: Record<string, { count: number; lockedUntil: number }>;
  rateLimit: Record<string, { windowStart: number; count: number }>;
  proxyPools: ProxyPool[];
  proxies: ProxyEntry[];
  proxyAssignments: ProxyAssignment[];
  mediaProviders: MediaProvider[];
  prompts: Prompt[];
  promptVersions: PromptVersion[];
  promptBindings: PromptBinding[];
  playgroundSessions: PlaygroundSession[];
  testerRuns: TesterRun[];
  backupSettings: BackupSettings;
  backups: BackupRecord[];
  cliTools: CliCustomTool[];
  maintenance?: { active: boolean; startedAt: number; reason: string } | null;
}

export function emptyState(): BexxState {
  return {
    schemaVersion: SCHEMA_VERSION,
    providers: [],
    modelMap: [],
    apiKeys: [],
    logs: [],
    admins: [],
    adminSessions: [],
    lockouts: {},
    rateLimit: {},
    proxyPools: [],
    proxies: [],
    proxyAssignments: [],
    mediaProviders: [],
    prompts: [],
    promptVersions: [],
    promptBindings: [],
    playgroundSessions: [],
    testerRuns: [],
    backupSettings: {
      enabled: false,
      schedule: "daily",
      hour: 3,
      retention: 7,
      includeLogs: false,
      includeSessions: true,
      encrypt: false,
    },
    backups: [],
    cliTools: [],
    maintenance: null,
    settings: {
      logRetentionHours: 72,
      defaultStrategy: "priority",
      fallbackOn429: true,
      fallbackOn5xx: true,
      requestTimeoutMs: 300000,
      publicBaseUrl: "",
      defaultLocale: "en",
      instanceName: "BexxGate",
      timezone: "UTC",
      idleTimeoutMinutes: 60,
      uiDensity: "comfortable",
      reduceMotion: false,
      showNavDescriptions: true,
    },
  };
}

export function stateFile(): string {
  return path.join(getConfig().dataDir, "bexxgate.json");
}

export function stateFileLock(): string {
  return stateFile() + ".lock";
}
