import crypto from "crypto";
import { NextRequest } from "next/server";

export const CSRF_COOKIE = "bexx_csrf";
export const CSRF_HEADER = "x-csrf-token";
const CSRF_MAX_AGE = 30 * 24 * 3600;

export function newCsrfToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

export function csrfCookie(token: string, secure = false): string {
  return `${CSRF_COOKIE}=${token}; Path=/; SameSite=Lax; Max-Age=${CSRF_MAX_AGE}${secure ? "; Secure" : ""}`;
}

export function clearCsrfCookie(secure = false): string {
  return `${CSRF_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function readCsrfCookie(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null;
  const m = cookieHeader.match(new RegExp("(?:^|;\\s*)" + CSRF_COOKIE + "=([^\\s;]+)"));
  return m ? m[1] : null;
}

export function csrfValid(req: NextRequest): boolean {
  const cookie = readCsrfCookie(req.headers.get("cookie"));
  const header = req.headers.get(CSRF_HEADER);
  if (!cookie || !header) return false;
  if (cookie.length !== header.length) return false;
  return crypto.timingSafeEqual(Buffer.from(cookie), Buffer.from(header));
}

export function needsCsrf(method: string): boolean {
  return !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
}
