"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { useLocale } from "./LocaleProvider";
import { Locale, SUPPORTED_LOCALES } from "@/lib/i18n";

const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  id: "Indonesia",
};

export function LocaleSwitcher({ compact }: { compact?: boolean }) {
  const { locale, setLocale } = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="btn btn-ghost btn-sm min-h-[36px]"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Change language"
      >
        <Icon name="globe" size={15} />
        {!compact && (
          <span className="font-mono text-[11px] uppercase">{locale}</span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-overlay" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            role="menu"
            className="absolute right-0 top-full z-overlay mt-1 w-44 rounded-md border border-line-subtle bg-surface-card p-1 shadow-e3"
          >
            {SUPPORTED_LOCALES.map((l) => (
              <button
                key={l}
                type="button"
                role="menuitem"
                onClick={() => {
                  setLocale(l);
                  setOpen(false);
                }}
                className={
                  "flex min-h-[40px] w-full items-center justify-between gap-2 rounded-sm px-2.5 text-[12.5px] transition-colors " +
                  (l === locale
                    ? "bg-surface-inset font-medium text-ink-900"
                    : "text-ink-600 hover:bg-surface-inset")
                }
              >
                <span>{LOCALE_NAMES[l]}</span>
                <span className="font-mono text-[10.5px] uppercase text-ink-400">{l}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
