import fs from "fs";
import path from "path";
import crypto from "crypto";

export interface BexxConfig {
  dataDir: string;
  encryptionSecret: string;
  adminUser: string;
  adminPass: string;
  adminSessionSecret: string;
  logRetentionHours: number;
  requestTimeoutMs: number;
  port: number;
}

function ensureDataDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(path.join(dir, "secret.key"))) {
    fs.writeFileSync(path.join(dir, "secret.key"), crypto.randomBytes(32).toString("hex"));
  }
}

export function loadConfig(): BexxConfig {
  const dataDir =
    process.env.DATA_DIR || process.env.BEXX_DATA_DIR || path.join(process.cwd(), "data");
  ensureDataDir(dataDir);

  const encryptionSecret = process.env.BEXX_ENCRYPTION_SECRET;
  const secretFile = path.join(dataDir, "secret.key");
  const adminUser = process.env.ADMIN_USER || "admin";
  const adminPass = process.env.ADMIN_PASSWORD || "admin";
  const adminSessionSecret = process.env.ADMIN_SESSION_SECRET || process.env.BEXX_ENCRYPTION_SECRET;

  return {
    dataDir,
    encryptionSecret:
      encryptionSecret ||
      (fs.existsSync(secretFile) ? fs.readFileSync(secretFile, "utf8").trim() : "bexxgate-insecure-secret"),
    adminUser,
    adminPass,
    adminSessionSecret:
      adminSessionSecret ||
      (fs.existsSync(secretFile) ? fs.readFileSync(secretFile, "utf8").trim() : "bexxgate-insecure-secret"),
    logRetentionHours: Number(process.env.LOG_RETENTION_HOURS || 72),
    requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS || 300000),
    port: Number(process.env.PORT || process.env.SERVER_PORT || 3000),
  };
}

let cached: BexxConfig | null = null;

export function getConfig(): BexxConfig {
  if (!cached) cached = loadConfig();
  return cached;
}

export function resetConfig() {
  cached = null;
}
