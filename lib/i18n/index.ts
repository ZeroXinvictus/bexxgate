export type Locale = "en" | "id";

export const SUPPORTED_LOCALES: Locale[] = ["en", "id"];

export function detectLocaleFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return "en";
  const parts = header
    .toLowerCase()
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    const [tag, qStr] = part.split(";");
    const q = qStr ? Number(qStr.replace("q=", "").trim()) : 1;
    const prefix = tag.split("-")[0];
    if (prefix === "id" && q >= 0.5) return "id";
  }
  return "en";
}

export function normalizeLocale(value: unknown): Locale {
  if (typeof value !== "string") return "en";
  const v = value.toLowerCase();
  if (v.startsWith("id")) return "id";
  return "en";
}

export function formatNumber(n: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  try {
    return new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", options).format(n);
  } catch {
    return String(n);
  }
}

export function formatDate(ts: number, locale: Locale): string {
  try {
    return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-GB", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(0, 16).replace("T", " ");
  }
}

export function formatCurrency(usd: number, locale: Locale): string {
  try {
    return new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 3,
    }).format(usd);
  } catch {
    return "$" + usd.toFixed(3);
  }
}
