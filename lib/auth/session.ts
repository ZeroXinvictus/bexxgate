import { NextRequest } from "next/server";
import { loadState, updateState } from "../store/store";
import {
  findSessionById,
  ensureAdminsSeeded,
  isAdminLocked,
  isRateLimited,
  recordFailure,
  clearLockout,
  createSessionForAdmin,
  deleteSession,
  revokeOtherSessionsForAdmin,
  touchSession,
} from "./admin-store";
import { verifyPassword, hashPassword } from "./password";
import { loggerFor } from "../logger";

const authLog = loggerFor("auth");
const TOUCH_INTERVAL_MS = 60_000;
const FAILURE_DELAY_MS = 280;

export interface SessionClaims {
  user: string;
  role: "admin";
  sessionId?: string;
}

export interface LoginResult {
  ok: boolean;
  sessionId?: string;
  ttlSeconds?: number;
  error?: string;
  lockedUntil?: number;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractSessionId(cookieHeaderStr: string): string | null {
  const m = cookieHeaderStr.match(/(?:^|;\s*)bexx_session=([^\s;]+)/);
  return m ? m[1] : null;
}

export function isSecureRequest(req: NextRequest): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return new URL(req.url).protocol === "https:";
}

export async function verifySession(cookieHeaderStr: string | undefined): Promise<SessionClaims | null> {
  await ensureAdminsSeeded();
  const state = await loadState();
  const id = extractSessionId(cookieHeaderStr || "");
  if (!id) return null;
  const session = findSessionById(state, id);
  if (!session) return null;
  const idleMinutes = state.settings.idleTimeoutMinutes || 0;
  if (idleMinutes > 0 && Date.now() - session.lastActive > idleMinutes * 60_000) {
    await deleteSession(session.id);
    authLog.info("session expired after idle window", { sessionId: session.id, idleMinutes });
    return null;
  }
  if (Date.now() - session.lastActive > TOUCH_INTERVAL_MS) {
    await touchSession(session.id);
    session.lastActive = Date.now();
  }
  return { user: session.username, role: "admin", sessionId: session.id };
}

export function clearSessionCookie(secure = false): string {
  return `bexx_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function sessionCookieForToken(id: string, ttlSeconds: number, secure = false): string {
  return `bexx_session=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ttlSeconds}${secure ? "; Secure" : ""}`;
}

export async function login(
  username: string,
  password: string,
  ipKey: string,
  userAgent: string,
  ip: number,
  remember: boolean
): Promise<LoginResult> {
  await ensureAdminsSeeded();
  const state = await loadState();
  if (isAdminLocked(username, state)) {
    const lock = state.lockouts?.[username];
    authLog.warn("login rejected: account locked", { username, ipKey });
    await delay(FAILURE_DELAY_MS);
    return {
      ok: false,
      error: "Account is temporarily locked after too many failed attempts. Try again in a few minutes.",
      lockedUntil: lock?.lockedUntil,
    };
  }
  if (isRateLimited(ipKey, state)) {
    authLog.warn("login rejected: rate limit", { username, ipKey });
    await delay(FAILURE_DELAY_MS);
    return { ok: false, error: "Too many sign-in attempts from this address. Wait a minute and try again." };
  }

  const admin = state.admins.find((a) => a.username === username);
  const valid = admin ? await verifyPassword(password, admin) : false;
  if (!valid) {
    await recordFailure(username, ipKey);
    authLog.warn("failed login attempt", { username, ipKey });
    await delay(FAILURE_DELAY_MS);
    return { ok: false, error: "Invalid username or password." };
  }

  clearLockout(username, state);
  const { session } = await createSessionForAdmin(admin, userAgent, ip, remember);
  const ttlSeconds = Math.max(60, Math.floor((session.expiresAt - Date.now()) / 1000));
  authLog.info("login ok", { username, ipKey, remember });
  return { ok: true, sessionId: session.id, ttlSeconds };
}

export async function logout(sessionId: string): Promise<void> {
  await deleteSession(sessionId);
}

export async function logoutAllForUser(username: string): Promise<void> {
  const state = await loadState();
  const admin = state.admins.find((a) => a.username === username);
  if (!admin) return;
  await revokeOtherSessionsForAdmin(admin.id);
}

export async function changePassword(
  username: string,
  current: string,
  next: string,
  keepSessionId?: string
): Promise<{ ok: boolean; error?: string }> {
  await ensureAdminsSeeded();
  const state = await loadState();
  const admin = state.admins.find((a) => a.username === username);
  if (!admin) return { ok: false, error: "User not found." };
  const valid = await verifyPassword(current, admin);
  if (!valid) {
    authLog.warn("password change failed: current password wrong", { username });
    await delay(FAILURE_DELAY_MS);
    return { ok: false, error: "Current password is not correct." };
  }
  if (next.length < 8) return { ok: false, error: "New password must be at least 8 characters." };
  const { hash, salt } = await hashPassword(next);
  const adminId = admin.id;
  await updateState((s) => {
    const a = s.admins.find((x) => x.id === adminId);
    if (a) {
      a.passwordHash = hash;
      a.salt = salt;
    }
    s.adminSessions = (s.adminSessions || []).filter(
      (ses) => ses.adminId !== adminId || ses.id === keepSessionId
    );
  });
  authLog.info("admin password changed, other sessions revoked", { username });
  return { ok: true };
}

export async function updateAdminLocale(username: string, locale: "en" | "id"): Promise<void> {
  await updateState((s) => {
    const admin = s.admins.find((a) => a.username === username);
    if (admin) admin.locale = locale;
  });
}
