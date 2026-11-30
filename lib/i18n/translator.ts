import { Locale, SUPPORTED_LOCALES } from "./index";
import enMessages from "./locales/en.json";
import idMessages from "./locales/id.json";

type Dict = Record<string, unknown>;

const EN: Dict = enMessages;
const ID: Dict = idMessages;

const LOCALES: Record<Locale, Dict> = {
  en: EN,
  id: ID,
};

function lookup(obj: Dict, path: string): string | undefined {
  const parts = path.split(".");
  let current: unknown = obj;
  for (const part of parts) {
    if (typeof current !== "object" || current === null) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "string" ? current : undefined;
}

export function translate(
  locale: Locale | string,
  key: string,
  params?: Record<string, string | number>
): string {
  const code: Locale = (SUPPORTED_LOCALES as string[]).includes(locale)
    ? (locale as Locale)
    : "en";
  const raw = lookup(LOCALES[code], key) ?? lookup(LOCALES.en, key) ?? key;
  if (!params) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => {
    const v = params[name];
    return v !== undefined ? String(v) : m;
  });
}

export function collectAllKeys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [];
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "object" && v !== null) {
      out.push(...collectAllKeys(v, p));
    } else {
      out.push(p);
    }
  }
  return out;
}

export function checkLocaleParity(): { missing: string[]; unused: string[] } {
  const enKeys = collectAllKeys(EN).sort();
  const idKeys = collectAllKeys(ID).sort();
  const enSet = new Set(enKeys);
  const idSet = new Set(idKeys);
  const missing = idKeys.filter((k) => !enSet.has(k));
  const unused = enKeys.filter((k) => !idSet.has(k));
  return { missing, unused };
}

export function allUsedKeys(): string[] {
  return collectAllKeys(EN);
}
