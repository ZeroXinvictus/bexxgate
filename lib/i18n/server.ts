import { cookies } from "next/headers";
import { loadState } from "../store/store";
import { Locale, normalizeLocale, SUPPORTED_LOCALES } from "./index";
import { translate } from "./translator";

export async function getServerLocale(): Promise<Locale> {
  try {
    const cookieLocale = cookies().get("bexx_locale")?.value;
    if (cookieLocale && (SUPPORTED_LOCALES as string[]).includes(cookieLocale)) {
      return cookieLocale as Locale;
    }
    const state = await loadState();
    return normalizeLocale(state.settings.defaultLocale);
  } catch {
    return "en";
  }
}

export async function getServerT(): Promise<{
  locale: Locale;
  t: (key: string, params?: Record<string, string | number>) => string;
}> {
  const locale = await getServerLocale();
  return {
    locale,
    t: (key, params) => translate(locale, key, params),
  };
}
