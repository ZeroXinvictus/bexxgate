import crypto from "crypto";
import { loggerFor } from "../logger";

export interface AdminUser {
  id: string;
  username: string;
  passwordHash: string;
  salt: string;
  createdAt: number;
  lastLoginAt: number;
  locale?: "en" | "id";
}

export interface AdminSession {
  id: string;
  adminId: string;
  username: string;
  userAgent: string;
  ip: number;
  createdAt: number;
  lastActive: number;
  expiresAt: number;
  remember: boolean;
}

const authLog = loggerFor("auth");

export function hashPassword(password: string, saltHex?: string): Promise<{ hash: string; salt: string }> {
  const salt = saltHex ? Buffer.from(saltHex, "hex") : crypto.randomBytes(16);
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, derived) => {
      if (err) return reject(err);
      resolve({ hash: derived.toString("hex"), salt: salt.toString("hex") });
    });
  });
}

export async function verifyPassword(password: string, admin: AdminUser): Promise<boolean> {
  const { hash } = await hashPassword(password, admin.salt);
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(admin.passwordHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function newSessionId(): string {
  return crypto.randomBytes(24).toString("hex");
}

export async function seedAdminIfMissing(
  addAdmin: (a: AdminUser) => void,
  envUser: string,
  envPass: string,
  exists: (username: string) => boolean
): Promise<void> {
  if (exists(envUser)) return;
  const { hash, salt } = await hashPassword(envPass);
  addAdmin({
    id: crypto.randomUUID(),
    username: envUser,
    passwordHash: hash,
    salt,
    createdAt: Date.now(),
    lastLoginAt: 0,
  });
  authLog.info("seeded admin user from env", { username: envUser });
}

export function maskSession(s: AdminSession) {
  return {
    id: s.id,
    user: s.username,
    user_agent: s.userAgent,
    ip: formatIp(s.ip),
    created_at: s.createdAt,
    last_active: s.lastActive,
    expires_at: s.expiresAt,
    remember: s.remember,
    current: false,
  };
}

export function formatIp(ip: number): string {
  const a = (ip >>> 24) & 0xff;
  const b = (ip >>> 16) & 0xff;
  const c = (ip >>> 8) & 0xff;
  const d = ip & 0xff;
  return `${a}.${b}.${c}.${d}`;
}
