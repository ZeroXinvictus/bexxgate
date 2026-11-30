"use client";

import { useEffect, useRef, useState } from "react";
import { NavList, primaryNav, systemNav } from "./NavList";
import { Icon } from "@/components/Icon";
import { RouteTrace } from "@/components/RouteTrace";
import { useLocale } from "@/components/i18n/LocaleProvider";

export function MobileNav({ cooling, enabledProviders }: { cooling: number; enabledProviders: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const { t } = useLocale();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const onClose = () => setOpen(false);
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  function show() {
    ref.current?.showModal();
    setOpen(true);
  }

  function hide() {
    ref.current?.close();
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-label="Open navigation"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="btn btn-ghost btn-sm -ml-1 lg:hidden"
      >
        <Icon name="menu" size={18} />
      </button>

      <dialog
        ref={ref}
        aria-label="Navigation"
        className="m-0 h-dvh max-h-dvh w-[min(88vw,300px)] max-w-none border-0 bg-surface-nav p-0 shadow-e4 lg:hidden"
        style={{ marginLeft: 0 }}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-line-subtle px-4 py-3">
            <div className="flex min-h-[44px] items-center gap-2">
              <RouteTrace variant="mark" className="h-4 w-6" />
              <span className="font-display text-[16px] font-semibold text-ink-900">BexxGate</span>
            </div>
            <button type="button" onClick={hide} aria-label="Close navigation" className="btn btn-ghost btn-sm">
              <Icon name="x" size={18} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <p className="section-label mb-2 px-2.5">{t("nav.operate")}</p>
            <NavList items={primaryNav} onNavigate={hide} compact />
            <p className="section-label mb-2 mt-5 px-2.5">{t("nav.system")}</p>
            <NavList items={systemNav} onNavigate={hide} compact />
          </div>
          <div className="border-t border-line-subtle p-3">
            <p className="flex items-center gap-2 text-[11.5px] text-ink-500">
              <span className="status-dot" style={{ background: cooling > 0 ? "var(--warning-500)" : "var(--success-500)" }} />
              {enabledProviders} providers enabled, {cooling} cooling
            </p>
          </div>
        </div>
      </dialog>
    </>
  );
}
