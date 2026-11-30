"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { translate } from "@/lib/i18n/translator";
import { Locale, SUPPORTED_LOCALES } from "@/lib/i18n";

export interface LocaleContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const Ctx = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: () => {},
  t: (k, p) => translate("en", k, p),
});

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : null;
}

function writeCookie(name: string, value: string): void {
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; SameSite=Lax; Max-Age=31536000`;
}

export function LocaleProvider({
  initial,
  children,
}: {
  initial?: Locale;
  children: ReactNode;
}) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(initial ?? "en");

  useEffect(() => {
    if (initial) setLocaleState(initial);
  }, [initial]);

  const setLocale = useCallback(
    (l: Locale) => {
      setLocaleState(l);
      writeCookie("bexx_locale", l);
      document.documentElement.lang = l;
      fetch("/api/settings/locale", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ locale: l }),
      }).catch(() => {});
      router.refresh();
    },
    [router]
  );

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => translate(locale, key, params),
    [locale]
  );

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLocale(): LocaleContextValue {
  return useContext(Ctx);
}
