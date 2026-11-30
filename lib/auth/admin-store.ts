import { AdminUser, AdminSession, newSessionId } from "./password";
import { updateState, loadState } from "../store/store";
import type { BexxState } from "../types";
import { loggerFor } from "../logger";

const authLog = loggerFor("auth");

const SESSION_TTL_MS = 12 * 3600 * 1000;
const REMEMBER_TTL_MS = 30 * 24 * 3600 * 1000;

const LOCK_MAX_FAILURES = 5;
const LOCK_MINUTES = 5;
const RATE_PER_MINUTE = 30;

interface Lockout {
  count: number;
  lockedUntil: number;
}

export function ensureStateShape(state: BexxState): void {
  if (!Array.isArray(state.admins)) state.admins = [];
  if (!Array.isArray(state.adminSessions)) state.adminSessions = [];
  if (!state.lockouts) state.lockouts = {};
  if (!state.rateLimit) state.rateLimit = {};
  if (!Array.isArray(state.proxyPools)) state.proxyPools = [];
  if (!Array.isArray(state.proxies)) state.proxies = [];
  if (!Array.isArray(state.proxyAssignments)) state.proxyAssignments = [];
  if (!Array.isArray(state.mediaProviders)) state.mediaProviders = [];
  if (!Array.isArray(state.prompts)) state.prompts = [];
  if (!Array.isArray(state.promptVersions)) state.promptVersions = [];
  if (!Array.isArray(state.promptBindings)) state.promptBindings = [];
  if (!Array.isArray(state.playgroundSessions)) state.playgroundSessions = [];
  if (!Array.isArray(state.testerRuns)) state.testerRuns = [];
  if (!Array.isArray(state.backups)) state.backups = [];
  if (!Array.isArray(state.cliTools)) state.cliTools = [];
  state.adminSessions = state.adminSessions.filter((s) => s.expiresAt > Date.now() - 24 * 3600_000);
}

export async function ensureAdminsSeeded(): Promise<void> {
  const state = await loadState();
  ensureStateShape(state);
  const envUser = process.env.ADMIN_USER || "admin";
  const envPass = process.env.ADMIN_PASSWORD || "admin";
  const has = state.admins.some((a) => a.username === envUser);
  if (!has) {
    const { seedAdminIfMissing } = await import("./password");
    await updateState(async (s) => {
      ensureStateShape(s);
      await seedAdminIfMissing(
        (a) => s.admins.push(a),
        envUser,
        envPass,
        (u) => s.admins.some((x) => x.username === u)
      );
    });
  }
}

export function isAdminLocked(username: string, state: BexxState): boolean {
  ensureStateShape(state);
  const lock = state.lockouts?.[username];
  if (!lock) return false;
  if (lock.count >= LOCK_MAX_FAILURES && lock.lockedUntil > Date.now()) return true;
  return false;
}

export async function recordFailure(username: string, ipKey: string): Promise<void> {
  await updateState((s) => {
    ensureStateShape(s);
    const lock = s.lockouts![username] || { count: 0, lockedUntil: 0 };
    lock.count += 1;
    if (lock.count >= LOCK_MAX_FAILURES) {
      lock.lockedUntil = Date.now() + LOCK_MINUTES * 60 * 1000;
      authLog.warn("account locked after repeated failures", { username });
    }
    s.lockouts![username] = lock;

    const bucket = s.rateLimit![ipKey] || { windowStart: Date.now(), count: 0 };
    if (Date.now() - bucket.windowStart > 60_000) {
      bucket.windowStart = Date.now();
      bucket.count = 0;
    }
    bucket.count += 1;
    s.rateLimit![ipKey] = bucket;
  });
}

export function isRateLimited(ipKey: string, state: BexxState): boolean {
  ensureStateShape(state);
  const bucket = state.rateLimit?.[ipKey];
  if (!bucket) return false;
  if (Date.now() - bucket.windowStart > 60_000) return false;
  return bucket.count >= RATE_PER_MINUTE;
}

export function clearLockout(username: string, state: BexxState): void {
  ensureStateShape(state);
  if (state.lockouts?.[username]) {
    delete state.lockouts![username];
  }
}

export async function createSessionForAdmin(
  admin: AdminUser,
  userAgent: string,
  ip: number,
  remember: boolean
): Promise<{ session: AdminSession; cookie: string }> {
  const now = Date.now();
  const id = newSessionId();
  const session: AdminSession = {
    id,
    adminId: admin.id,
    username: admin.username,
    userAgent,
    ip,
    createdAt: now,
    lastActive: now,
    expiresAt: now + (remember ? REMEMBER_TTL_MS : SESSION_TTL_MS),
    remember,
  };
  await updateState((s) => {
    ensureStateShape(s);
    s.adminSessions!.push(session);
    const a = s.admins!.find((x) => x.id === admin.id);
    if (a) a.lastLoginAt = now;
  });
  authLog.info("admin session created", { adminId: admin.id, remember });
  const ttlSec = Math.max(60, Math.floor((session.expiresAt - now) / 1000));
  const cookie = `bexx_session=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ttlSec}`;
  return { session, cookie };
}

export function findSessionById(state: BexxState, id: string): AdminSession | undefined {
  ensureStateShape(state);
  return state.adminSessions!.find((s) => s.id === id && s.expiresAt > Date.now());
}

export async function touchSession(id: string): Promise<void> {
  await updateState((s) => {
    ensureStateShape(s);
    const ses = s.adminSessions!.find((x) => x.id === id);
    if (ses) ses.lastActive = Date.now();
  });
}

export async function deleteSession(id: string): Promise<void> {
  await updateState((s) => {
    ensureStateShape(s);
    s.adminSessions!.splice(
      0,
      s.adminSessions!.length,
      ...s.adminSessions!.filter((x) => x.id !== id)
    );
  });
  authLog.info("admin session revoked", { sessionId: id });
}

export async function revokeOtherSessionsForAdmin(adminId: string, keepId?: string): Promise<number> {
  let revoked = 0;
  await updateState((s) => {
    ensureStateShape(s);
    const before = s.adminSessions!.length;
    s.adminSessions!.splice(
      0,
      before,
      ...s.adminSessions!.filter((x) => x.adminId !== adminId || x.id === keepId)
    );
    revoked = before - s.adminSessions!.filter((x) => x.adminId === adminId || x.id === keepId).length;
  });
  authLog.info("other sessions revoked", { adminId, revoked });
  return revoked;
}

export async function revokeAllSessions(): Promise<void> {
  await updateState((s) => {
    ensureStateShape(s);
    s.adminSessions!.length = 0;
  });
  authLog.info("all admin sessions revoked", {});
}
