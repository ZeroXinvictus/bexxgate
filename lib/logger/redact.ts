import path from "path";

const SECRET_KEYS = new Set([
  "apikey",
  "api_key",
  "apikeyenc",
  "apitoken",
  "token",
  "password",
  "secret",
  "authorization",
  "proxyauth",
  "proxyauthenc",
  "bearer",
  "cookie",
]);

export function redactValue(key: string, value: unknown): unknown {
  const normalized = key.toLowerCase().replace(/[-_\s]/g, "");
  if (SECRET_KEYS.has(normalized)) {
    if (typeof value === "string" && value.length > 8) {
      return value.slice(0, 4) + "…redacted";
    }
    return "…redacted";
  }
  return value;
}

export function redact(obj: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!obj) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (Array.isArray(v)) {
      out[k] = v.map((item) =>
        typeof item === "string" && (k.toLowerCase().includes("token") || k.toLowerCase().includes("secret"))
          ? maskString(item)
          : item,
      );
    } else if (
      typeof v === "string" &&
      (k.toLowerCase().includes("token") ||
        k.toLowerCase().includes("secret") ||
        k.toLowerCase().includes("password") ||
        k.toLowerCase().includes("authorization"))
    ) {
      out[k] = maskString(v);
    } else {
      out[k] = redactValue(k, v);
    }
  }
  return out;
}

function maskString(value: string): string {
  if (value.length <= 8) return "…redacted";
  return value.slice(0, 4) + "…" + value.slice(-4);
}

export function redactString(value: string): string {
  let out = value;
  out = out.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer …redacted");
  out = out.replace(/([Aa]pi[_-]?[Kk]ey[:=]\s*)[A-Za-z0-9._~+/=-]{8,}/gi, "$1…redacted");
  out = out.replace(/([Pp]assword[:=]\s*)\S+/gi, "$1…redacted");
  out = out.replace(/([Tt]oken[:=]\s*)[A-Za-z0-9._~+/=-]{8,}/gi, "$1…redacted");
  out = out.replace(/([Ss]ecret[:=]\s*)\S+/gi, "$1…redacted");
  out = out.replace(/(bexx_[A-Fa-f0-9]{8,})/gi, "bexx_…redacted");
  return out;
}
