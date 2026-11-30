import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getConfig } from "../config";
import { loadState, updateState } from "../store/store";
import { BexxState, BackupRecord, BackupSettings } from "../types";
import { loggerFor } from "../logger";

const backupLog = loggerFor("backup");
const FORMAT = "bexxgate-backup";
const VERSION = 1;
const ALG = "aes-256-gcm";

export function backupDir(): string {
  const dir = path.join(getConfig().dataDir, "backups");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function safeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function timestampName(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return [
    now.getUTCFullYear(),
    pad(now.getUTCMonth() + 1),
    pad(now.getUTCDate()),
    "-",
    pad(now.getUTCHours()),
    pad(now.getUTCMinutes()),
    pad(now.getUTCSeconds()),
  ].join("");
}

function deriveKey(secret: string, salt: string): Buffer {
  return crypto.scryptSync(secret, salt, 32);
}

function encryptPayload(json: string): Record<string, unknown> {
  const salt = crypto.randomBytes(12).toString("hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALG, deriveKey(getConfig().encryptionSecret, salt), iv);
  const data = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  return {
    format: FORMAT,
    version: VERSION,
    encrypted: true,
    algorithm: ALG,
    salt,
    iv: iv.toString("hex"),
    tag: cipher.getAuthTag().toString("hex"),
    data: data.toString("base64"),
  };
}

function decryptPayload(payload: any): string {
 if (!payload.encrypted) {
 if (payload.snapshot !== undefined) return JSON.stringify(payload);
 throw new Error("Backup payload is missing snapshot data.");
 }
 if (payload.algorithm !== ALG) throw new Error("Backup uses an unsupported cipher.");
 const key = deriveKey(getConfig().encryptionSecret, String(payload.salt || ""));
 const decipher = crypto.createDecipheriv(ALG, key, Buffer.from(String(payload.iv || ""), "hex"));
 decipher.setAuthTag(Buffer.from(String(payload.tag || ""), "hex"));
 const decoded = Buffer.concat([
 decipher.update(Buffer.from(String(payload.data || ""), "base64")),
 decipher.final(),
 ]);
 return decoded.toString("utf8");
}

function countCollections(snapshot: Record<string, unknown>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const [key, value] of Object.entries(snapshot)) {
    if (Array.isArray(value)) counts[key] = value.length;
    else if (value && typeof value === "object") counts[key] = Object.keys(value as object).length;
  }
  return counts;
}

function snapshotOf(state: BexxState, settings: BackupSettings): Record<string, unknown> {
  const snapshot: Record<string, unknown> = {
    providers: state.providers,
    modelMap: state.modelMap,
    apiKeys: state.apiKeys,
    proxyPools: state.proxyPools,
    proxies: state.proxies,
    proxyAssignments: state.proxyAssignments,
    mediaProviders: state.mediaProviders,
    prompts: state.prompts,
    promptVersions: state.promptVersions,
    promptBindings: state.promptBindings,
    settings: state.settings,
    backupSettings: state.backupSettings,
    cliTools: state.cliTools,
  };
  if (settings.includeLogs) snapshot.logs = state.logs;
  if (settings.includeSessions) snapshot.adminSessions = state.adminSessions;
  return snapshot;
}

export interface CreateBackupOptions {
  includeLogs?: boolean;
  includeSessions?: boolean;
  encrypt?: boolean;
  label?: string;
}

export async function createBackup(options: CreateBackupOptions = {}): Promise<BackupRecord> {
  const state = await loadState();
  const settings: BackupSettings = {
    ...state.backupSettings,
    includeLogs: options.includeLogs ?? state.backupSettings.includeLogs,
    includeSessions: options.includeSessions ?? state.backupSettings.includeSessions,
    encrypt: options.encrypt ?? state.backupSettings.encrypt,
  };
  const snapshot = snapshotOf(state, settings);
  const meta = {
    format: FORMAT,
    version: VERSION,
    createdAt: Date.now(),
    label: options.label ? safeName(options.label).slice(0, 60) : "",
    collections: countCollections(snapshot),
  };
  const json = JSON.stringify({ ...meta, encrypted: false, snapshot });
  const payload = settings.encrypt ? encryptPayload(json) : { ...meta, encrypted: false, snapshot };
  const content = JSON.stringify(payload, null, 2);
  const checksum = crypto.createHash("sha256").update(content).digest("hex");

  const record: BackupRecord = {
    id: crypto.randomUUID(),
    file: `backup-${timestampName()}-${crypto.randomBytes(4).toString("hex")}.json`,
    createdAt: Date.now(),
    size: Buffer.byteLength(content, "utf8"),
    checksum,
    encrypted: Boolean(settings.encrypt),
    collections: meta.collections,
  };
  const target = path.join(backupDir(), record.file);
  const temp = target + ".tmp";
  fs.writeFileSync(temp, content, { mode: 0o600 });
  fs.renameSync(temp, target);

  await updateState((s) => {
    s.backups.unshift(record);
    pruneBackupsInState(s);
  });
  backupLog.info("backup created", { id: record.id, size: record.size, encrypted: record.encrypted });
  return record;
}

function pruneBackupsInState(state: BexxState): void {
  const retention = Math.max(1, Math.min(365, state.backupSettings.retention || 7));
  const keep = state.backups.slice(0, retention);
  const removed = state.backups.slice(retention);
  state.backups = keep;
  if (removed.length > 0) {
    for (const record of removed) {
      try {
        fs.rmSync(path.join(backupDir(), record.file), { force: true });
      } catch {
        undefined;
      }
    }
    backupLog.debug("pruned old backups", { removed: removed.length });
  }
}

export function readBackupFile(record: BackupRecord): string {
  const file = path.join(backupDir(), path.basename(record.file));
  if (!fs.existsSync(file)) throw new Error("Backup file is missing on disk.");
  return fs.readFileSync(file, "utf8");
}

export function backupFilePath(record: BackupRecord): string {
  return path.join(backupDir(), path.basename(record.file));
}

export function verifyBackupContent(record: BackupRecord, content: string): boolean {
  const checksum = crypto.createHash("sha256").update(content).digest("hex");
  return checksum === record.checksum;
}

export interface RestoreOptions {
  includeSessions?: boolean;
  includeLogs?: boolean;
}

export async function restoreBackup(record: BackupRecord, options: RestoreOptions = {}): Promise<Record<string, number>> {
  const content = readBackupFile(record);
  if (!verifyBackupContent(record, content)) {
    throw new Error("Backup checksum does not match. The file may be corrupted.");
  }
  const payload = JSON.parse(content);
  if (!payload || payload.format !== FORMAT) {
    throw new Error("File is not a BexxGate backup.");
  }
  const json = decryptPayload(payload);
  let snapshot: any;
  try {
    snapshot = JSON.parse(json).snapshot ?? JSON.parse(json);
  } catch {
    throw new Error("Backup contents could not be parsed.");
  }
  if (!snapshot || typeof snapshot !== "object") throw new Error("Backup has no snapshot object.");

  const arrayKeys = [
    "providers",
    "modelMap",
    "apiKeys",
    "proxyPools",
    "proxies",
    "proxyAssignments",
    "mediaProviders",
    "prompts",
    "promptVersions",
    "promptBindings",
    "cliTools",
  ];
  for (const key of arrayKeys) {
    if (snapshot[key] !== undefined && !Array.isArray(snapshot[key])) {
      throw new Error(`Backup field '${key}' is not an array.`);
    }
  }

  await updateState((s) => {
    s.maintenance = { active: true, startedAt: Date.now(), reason: "restore" };
  });
  try {
    await updateState((s) => {
      for (const key of arrayKeys) {
        if (Array.isArray(snapshot[key])) (s as any)[key] = snapshot[key];
      }
      if (snapshot.settings && typeof snapshot.settings === "object") {
        s.settings = { ...s.settings, ...snapshot.settings };
      }
      if (snapshot.backupSettings && typeof snapshot.backupSettings === "object") {
        s.backupSettings = { ...s.backupSettings, ...snapshot.backupSettings };
      }
      if (options.includeSessions && Array.isArray(snapshot.adminSessions)) {
        s.adminSessions = snapshot.adminSessions;
      }
      if (options.includeLogs && Array.isArray(snapshot.logs)) {
        s.logs = snapshot.logs;
      }
    });
  } finally {
    await updateState((s) => {
      s.maintenance = null;
    });
  }
  backupLog.info("backup restored", { id: record.id, includeSessions: Boolean(options.includeSessions) });
  return countCollections(snapshot);
}

export function deleteBackupFile(record: BackupRecord): void {
  try {
    fs.rmSync(backupFilePath(record), { force: true });
  } catch {
    undefined;
  }
}

export function nextRunAt(settings: BackupSettings, from = Date.now()): number {
  const intervalMs = (settings.schedule === "weekly" ? 7 : 1) * 24 * 3600 * 1000;
  const hour = Math.max(0, Math.min(23, settings.hour));
  const base = new Date(from);
  const next = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), hour, 0, 0, 0));
  if (next.getTime() <= from) next.setUTCDate(next.getUTCDate() + 1);
  if (settings.schedule === "weekly") {
    while (next.getUTCDay() !== 0) next.setUTCDate(next.getUTCDate() + 1);
    if (next.getTime() <= from) next.setUTCDate(next.getUTCDate() + 7);
  }
  return next.getTime();
}

let running = false;

export async function runScheduledBackupIfDue(): Promise<BackupRecord | null> {
  if (running) return null;
  running = true;
  try {
    const state = await loadState();
    const settings = state.backupSettings;
    if (!settings.enabled) return null;
    const due = settings.nextRunAt || nextRunAt(settings);
    if (Date.now() < due) {
      if (!settings.nextRunAt) {
        await updateState((s) => {
          s.backupSettings.nextRunAt = due;
        });
      }
      return null;
    }
    const record = await createBackup();
    await updateState((s) => {
      s.backupSettings.lastRunAt = Date.now();
      s.backupSettings.nextRunAt = nextRunAt(s.backupSettings, Date.now());
    });
    return record;
  } catch (err) {
    backupLog.error("scheduled backup failed", { error: err instanceof Error ? err.message : String(err) });
    return null;
  } finally {
    running = false;
  }
}

let timer: NodeJS.Timeout | null = null;

export function startBackupScheduler(): void {
  if (timer) return;
  const tick = () => {
    void runScheduledBackupIfDue();
    const state = loadState().catch(() => null);
    void state;
  };
  timer = setInterval(tick, 60_000);
  if (typeof (timer as any).unref === "function") (timer as any).unref();
  setTimeout(tick, 5_000);
}
