#!/usr/bin/env node
import crypto from "crypto";
import fs from "fs";
import path from "path";

const FORMAT = "bexxgate-backup";
const VERSION = 1;
const ALG = "aes-256-gcm";

function dataDir() {
  const fromEnv = process.env.DATA_DIR || process.env.BEXX_DATA_DIR;
  return fromEnv ? path.resolve(fromEnv) : path.join(process.cwd(), "data");
}

function statePath() {
  return path.join(dataDir(), "bexxgate.json");
}

function backupDir() {
  const dir = path.join(dataDir(), "backups");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function secret() {
  const fromEnv = process.env.BEXX_ENCRYPTION_SECRET;
  if (fromEnv) return fromEnv;
  const file = path.join(dataDir(), "secret.key");
  if (fs.existsSync(file)) return fs.readFileSync(file, "utf8").trim();
  return "bexxgate-insecure-secret";
}

function timestampName(now = new Date()) {
  const pad = (v) => String(v).padStart(2, "0");
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
}

function countCollections(snapshot) {
  const counts = {};
  for (const [key, value] of Object.entries(snapshot)) {
    if (Array.isArray(value)) counts[key] = value.length;
    else if (value && typeof value === "object") counts[key] = Object.keys(value).length;
  }
  return counts;
}

function encryptPayload(json, passphrase) {
  const salt = crypto.randomBytes(12).toString("hex");
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(passphrase, salt, 32);
  const cipher = crypto.createCipheriv(ALG, key, iv);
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

function main() {
  const args = process.argv.slice(2);
  const includeLogs = args.includes("--logs");
  const includeSessions = args.includes("--sessions");
  const useEncryption = args.includes("--encrypt");
  const label = args.find((a) => a.startsWith("--label="))?.slice("--label=".length) || "";

  const file = statePath();
  if (!fs.existsSync(file)) {
    console.error(`State file not found: ${file}`);
    process.exit(1);
  }
  const state = JSON.parse(fs.readFileSync(file, "utf8"));
  const settings = {
    includeLogs,
    includeSessions,
    encrypt: useEncryption,
  };
  const snapshot = {
    providers: state.providers || [],
    modelMap: state.modelMap || [],
    apiKeys: state.apiKeys || [],
    proxyPools: state.proxyPools || [],
    proxies: state.proxies || [],
    proxyAssignments: state.proxyAssignments || [],
    mediaProviders: state.mediaProviders || [],
    prompts: state.prompts || [],
    promptVersions: state.promptVersions || [],
    promptBindings: state.promptBindings || [],
    settings: state.settings || {},
    backupSettings: state.backupSettings || {},
    cliTools: state.cliTools || [],
  };
  if (includeLogs) snapshot.logs = state.logs || [];
  if (includeSessions) snapshot.adminSessions = state.adminSessions || [];

  const meta = {
    format: FORMAT,
    version: VERSION,
    createdAt: Date.now(),
    label: label.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 60),
    collections: countCollections(snapshot),
  };
  const payload = useEncryption
    ? encryptPayload(JSON.stringify({ ...meta, encrypted: false, snapshot }), secret())
    : { ...meta, encrypted: false, snapshot };
  const content = JSON.stringify(payload, null, 2);
  const checksum = crypto.createHash("sha256").update(content).digest("hex");
  const name = `backup-${timestampName()}-${crypto.randomBytes(4).toString("hex")}.json`;
  const target = path.join(backupDir(), name);
  fs.writeFileSync(target + ".tmp", content, { mode: 0o600 });
  fs.renameSync(target + ".tmp", target);

  const record = {
    id: crypto.randomUUID(),
    file: name,
    createdAt: Date.now(),
    size: Buffer.byteLength(content, "utf8"),
    checksum,
    encrypted: useEncryption,
    collections: meta.collections,
  };
  state.backups = [record, ...(Array.isArray(state.backups) ? state.backups : [])];
  const retention = Math.max(1, Math.min(365, Number(state.backupSettings?.retention) || 7));
  const dropped = state.backups.slice(retention);
  state.backups = state.backups.slice(0, retention);
  for (const old of dropped) {
    try {
      fs.rmSync(path.join(backupDir(), path.basename(old.file)), { force: true });
    } catch {
      undefined;
    }
  }
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);

  console.log(`Backup written: ${target}`);
  console.log(record.encrypted ? "Encrypted with the instance secret." : "Plain JSON.");
  if (dropped.length) console.log(`Pruned ${dropped.length} older backup(s) beyond retention ${retention}.`);
}

main();
