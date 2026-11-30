"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useLocale } from "@/components/i18n/LocaleProvider";

const WARN_BEFORE_MS = 120_000;

export function IdleGuard({ timeoutMinutes }: { timeoutMinutes: number }) {
 const { t } = useLocale();
  const router = useRouter();
  const [warning, setWarning] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const lastActivity = useRef(Date.now());
  const warningRef = useRef(false);
 const expiringRef = useRef(false);
  const timeoutMs = Math.max(5, timeoutMinutes) * 60_000;

  const markActivity = useCallback(() => {
    lastActivity.current = Date.now();
  }, []);

  useEffect(() => {
    const events = ["mousedown", "keydown", "touchstart", "scroll"];
    let throttle = 0;
    const handler = () => {
      const now = Date.now();
      if (now - throttle < 1000) return;
      throttle = now;
      markActivity();
      if (warningRef.current) {
        warningRef.current = false;
        setWarning(false);
      }
    };
    for (const event of events) window.addEventListener(event, handler, { passive: true });
    return () => {
      for (const event of events) window.removeEventListener(event, handler);
    };
  }, [markActivity]);

  useEffect(() => {
    const timer = setInterval(() => {
      const idleFor = Date.now() - lastActivity.current;
      const left = timeoutMs - idleFor;
      if (left <= 0) {
 if (expiringRef.current) return;
 expiringRef.current = true;
 void fetch("/api/admin/logout", { method: "POST" }).catch(() => undefined);
 router.replace("/login?next=/dashboard&reason=idle");
 return;
 }
 setRemaining(left);
      const shouldWarn = left <= Math.min(WARN_BEFORE_MS, timeoutMs * 0.25);
      if (shouldWarn !== warningRef.current) {
        warningRef.current = shouldWarn;
        setWarning(shouldWarn);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [router, timeoutMs]);

  async function stay() {
    try {
      await fetch("/api/admin/session", { cache: "no-store" });
    } catch {
      undefined;
    }
    markActivity();
    warningRef.current = false;
    setWarning(false);
  }

  if (!warning) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-3" role="alertdialog" aria-live="assertive" aria-labelledby="idle-title">
      <div className="card flex w-full max-w-md flex-wrap items-center gap-3 p-3 shadow-e4">
        <Icon name="clock" size={18} className="text-warning-600" />
        <div className="min-w-0 flex-1">
          <p id="idle-title" className="text-[12.5px] font-semibold text-ink-900">{t("idle.title")}</p>
          <p className="text-[11.5px] text-ink-500">
            {(() => { const minutes = Math.max(1, Math.ceil(remaining / 1000 / 60)); return t("idle.detail", { minutes: String(minutes), plural: minutes === 1 ? "" : "s" }); })()}
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={stay}>{t("idle.stay")}</button>
      </div>
    </div>
  );
}
