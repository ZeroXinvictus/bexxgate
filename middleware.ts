import { NextRequest, NextResponse } from "next/server";

const CSRF_COOKIE = "bexx_csrf";
const CSRF_HEADER = "x-csrf-token";
const CSRF_MAX_AGE = 30 * 24 * 3600;

const PUBLIC_API = new Set([
  "/api/health",
  "/api/admin/login",
  "/api/admin/logout",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/setup",
  "/api/auth/session",
  "/api/settings",
  "/api/settings/locale",
]);

function jsonError(status: number, code: string, message: string): NextResponse {
  return new NextResponse(
    JSON.stringify({
      error: {
        message,
        type: status === 403 ? "permission_error" : "authentication_error",
        code,
        param: null,
      },
    }),
    {
      status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    }
  );
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  const match = header.match(new RegExp("(?:^|;\\s*)" + name + "=([^\\s;]+)"));
  return match ? match[1] : null;
}

function newToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function attachToken(response: NextResponse, token: string | null): NextResponse {
  if (token) return response;
  response.cookies.set(CSRF_COOKIE, newToken(), {
    path: "/",
    sameSite: "lax",
    maxAge: CSRF_MAX_AGE,
  });
  return response;
}

function requestOrigin(req: NextRequest): string {
 const forwardedHost = req.headers.get("x-forwarded-host");
 const host = forwardedHost || req.headers.get("host");
 if (host && /^[A-Za-z0-9.\-:]+$/.test(host)) {
 const forwardedProto = req.headers.get("x-forwarded-proto");
 const proto = forwardedProto === "https" || forwardedProto === "http" ? forwardedProto : "http";
 return `${proto}://${host}`;
 }
 return req.nextUrl.origin;
}

function redirectTo(req: NextRequest, pathname: string, search = ""): NextResponse {
 return NextResponse.redirect(new URL(`${pathname}${search}`, requestOrigin(req)));
}

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const cookieHeader = req.headers.get("cookie");
  const session = readCookie(cookieHeader, "bexx_session");
  const csrf = readCookie(cookieHeader, CSRF_COOKIE);
  const method = req.method.toUpperCase();
  const safe = method === "GET" || method === "HEAD" || method === "OPTIONS";

  if (pathname.startsWith("/dashboard")) {
 if (!session) {
 return redirectTo(req, "/login", `?next=${encodeURIComponent(pathname)}`);
 }
 return attachToken(NextResponse.next(), csrf);
 }

 if (pathname === "/login") {
 if (session) {
 return redirectTo(req, "/dashboard");
 }
 return attachToken(NextResponse.next(), csrf);
 }

 if (!pathname.startsWith("/api/")) return NextResponse.next();

  if (PUBLIC_API.has(pathname)) {
    return attachToken(NextResponse.next(), csrf);
  }

  const protectedPath =
    pathname.startsWith("/api/admin/") ||
    pathname.startsWith("/api/console/") ||
    pathname.startsWith("/api/auth/");
  if (!protectedPath) {
    return NextResponse.next();
  }

  if (!session) {
    return jsonError(401, "no_session", "Admin session is missing or expired. Sign in again.");
  }

  if (!safe) {
    const header = req.headers.get(CSRF_HEADER);
    const tokenMatches = Boolean(csrf && header && safeEqual(csrf, header));
    if (!tokenMatches && !sameOrigin(req)) {
      return jsonError(
        403,
        "csrf_failed",
        "CSRF token is missing or does not match. Reload the page and try again."
      );
    }
  }

  return attachToken(NextResponse.next(), csrf);
}

export const config = {
  matcher: ["/dashboard/:path*", "/login", "/api/:path*"],
};
