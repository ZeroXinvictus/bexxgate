"use client";

export const CSRF_COOKIE = "bexx_csrf";
export const CSRF_HEADER = "x-csrf-token";

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  body?: BodyInit | null;
  json?: unknown;
}

export function csrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp("(?:^|; )" + CSRF_COOKIE + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function apiFetch(input: string | URL | Request, options: ApiFetchOptions = {}): Promise<Response> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers);
  const { json, ...rest } = options;
  let body = rest.body;
  if (json !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(json);
  } else if (body !== undefined && body !== null && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(method) && !headers.has(CSRF_HEADER)) {
    const token = csrfToken();
    if (token) headers.set(CSRF_HEADER, token);
  }
  return fetch(input, { ...rest, body, headers, cache: "no-store", credentials: "same-origin" });
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

export async function apiJson<T = any>(
  input: string | URL | Request,
  options: ApiFetchOptions = {}
): Promise<ApiResult<T>> {
  const response = await apiFetch(input, options);
  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  const error =
    response.ok
      ? null
      : (data && typeof data === "object" && data.error && typeof data.error.message === "string"
          ? data.error.message
          : `Request failed with HTTP ${response.status}.`);
  return { ok: response.ok, status: response.status, data: data as T | null, error };
}
