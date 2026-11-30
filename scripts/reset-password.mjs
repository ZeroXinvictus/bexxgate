#!/usr/bin/env node
import crypto from "crypto";
import fs from "fs";
import path from "path";

function dataDir() {
  const fromEnv = process.env.DATA_DIR || process.env.BEXX_DATA_DIR;
  return fromEnv ? path.resolve(fromEnv) : path.join(process.cwd(), "data");
}

function statePath() {
  return path.join(dataDir(), "bexxgate.json");
}

function hashPassword(password, saltHex) {
  const salt = saltHex ? Buffer.from(saltHex, "hex") : crypto.randomBytes(16);
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, derived) => {
      if (err) return reject(err);
      resolve({ hash: derived.toString("hex"), salt: salt.toString("hex") });
    });
  });
}

function usage() {
  console.log("Usage: node scripts/reset-password.mjs <username> <new-password> [--revoke]");
  console.log("       node scripts/reset-password.mjs --list");
  console.log("Set DATA_DIR to point at a non-default data folder.");
}

async function main() {
  const args = process.argv.slice(2);
  const file = statePath();
  if (!fs.existsSync(file)) {
    console.error(`State file not found: ${file}`);
    process.exit(1);
  }
  const state = JSON.parse(fs.readFileSync(file, "utf8"));
  const admins = Array.isArray(state.admins) ? state.admins : [];

  if (args.includes("--list") || args.length === 0) {
    if (admins.length === 0) console.log("No admin user is stored.");
    for (const admin of admins) {
      console.log(`${admin.username}  (created ${new Date(admin.createdAt).toISOString()}, last login ${admin.lastLoginAt ? new Date(admin.lastLoginAt).toISOString() : "never"})`);
    }
    if (args.length === 0) usage();
    return;
  }

  const revoke = args.includes("--revoke");
  const positional = args.filter((a) => !a.startsWith("--"));
  const username = positional[0];
  const password = positional[1];
  if (!username || !password) {
    usage();
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Refusing to set a password shorter than 8 characters.");
    process.exit(1);
  }

  const admin = admins.find((a) => a.username.toLowerCase() === username.toLowerCase());
  if (!admin) {
    console.error(`No admin with username '${username}'.`);
    process.exit(1);
  }

  const { hash, salt } = await hashPassword(password);
  admin.passwordHash = hash;
  admin.salt = salt;
  state.admins = admins;
  if (revoke) {
    const before = Array.isArray(state.adminSessions) ? state.adminSessions.length : 0;
    state.adminSessions = [];
    state.lockouts = {};
    console.log(`Revoked ${before} session(s).`);
  }

  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
  console.log(`Password updated for '${admin.username}'.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
