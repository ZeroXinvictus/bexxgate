"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useLocale } from "@/components/i18n/LocaleProvider";

export interface AppearanceView {
  instanceName: string;
  timezone: string;
  defaultLocale: "en" | "id";
  idleTimeoutMinutes: number;
  uiDensity: "comfortable" | "compact";
  reduceMotion: boolean;
  showNavDescriptions: boolean;
}

export function AppearancePanel({ initial }: { initial: AppearanceView }) {
 const { t } = useLocale();
  const router = useRouter();
  const [instanceName, setInstanceName] = useState(initial.instanceName);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [defaultLocale, setDefaultLocale] = useState(initial.defaultLocale);
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] = useState(String(initial.idleTimeoutMinutes));
  const [uiDensity, setUiDensity] = useState(initial.uiDensity);
  const [reduceMotion, setReduceMotion] = useState(initial.reduceMotion);
  const [showNavDescriptions, setShowNavDescriptions] = useState(initial.showNavDescriptions);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const idle = Number(idleTimeoutMinutes);
    if (!Number.isInteger(idle) || idle < 5 || idle > 1440) {
      setError(t("appearance.idle_timeout_range"));
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          instanceName: instanceName.trim(),
          timezone: timezone.trim(),
          defaultLocale,
          idleTimeoutMinutes: idle,
          uiDensity,
          reduceMotion,
          showNavDescriptions,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || t("appearance.save_failed"));
        return;
      }
      setSaved(true);
      router.refresh();
      setTimeout(() => setSaved(false), 4000);
    } catch {
      setError(t("appearance.network_error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <fieldset className="card p-4" disabled={busy}>
        <legend className="px-1 text-[13px] font-semibold text-ink-900">{t("appearance.instance_title")}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="app-name">{t("appearance.instance_name_label")}</label>
            <input id="app-name" className="input mt-1" value={instanceName} onChange={(e) => setInstanceName(e.target.value)} maxLength={60} />
            <p className="field-hint">Shown in the browser title and sign-in screen.</p>
          </div>
          <div>
            <label className="field-label" htmlFor="app-tz">{t("appearance.timezone_label")}</label>
            <input id="app-tz" className="input mt-1 font-mono text-[12px]" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="UTC" />
            <p className="field-hint">IANA name used for schedule labels.</p>
          </div>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="app-locale">{t("appearance.default_ui_language")}</label>
            <select id="app-locale" className="select mt-1" value={defaultLocale} onChange={(e) => setDefaultLocale(e.target.value as "en" | "id")}>
              <option value="en">{t("appearance.locale_en")}</option>
              <option value="id">{t("appearance.locale_id")}</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="app-idle">{t("appearance.idle_timeout_label")}</label>
            <input id="app-idle" className="input mt-1" value={idleTimeoutMinutes} onChange={(e) => setIdleTimeoutMinutes(e.target.value)} inputMode="numeric" />
            <p className="field-hint">A signed-in admin is signed out after this much inactivity.</p>
          </div>
        </div>
      </fieldset>

      <fieldset className="card p-4" disabled={busy}>
        <legend className="px-1 text-[13px] font-semibold text-ink-900">{t("appearance.density_motion_title")}</legend>
        <div className="space-y-3">
          <div>
            <span className="field-label">{t("appearance.row_density")}</span>
            <div className="mt-1 flex gap-2">
              {([
                { id: "comfortable", label: "Comfortable" },
                { id: "compact", label: "Compact" },
              ] as const).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={uiDensity === option.id}
                  onClick={() => setUiDensity(option.id)}
                  className={
                    "btn btn-sm " + (uiDensity === option.id ? "btn-primary" : "btn-secondary")
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-start gap-2 text-[12.5px] text-ink-700">
            <input type="checkbox" className="mt-0.5" checked={reduceMotion} onChange={(e) => setReduceMotion(e.target.checked)} />
            <span>
              Reduce motion
              <span className="block text-[11px] text-ink-500">Turns off reveal and hover transitions across the dashboard.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-[12.5px] text-ink-700">
            <input type="checkbox" className="mt-0.5" checked={showNavDescriptions} onChange={(e) => setShowNavDescriptions(e.target.checked)} />
            <span>
              Show navigation descriptions
              <span className="block text-[11px] text-ink-500">Adds a one-line hint under each sidebar item on wide screens.</span>
            </span>
          </label>
        </div>
      </fieldset>

      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          <Icon name="check" size={14} />
          {busy ? "Saving" : "Save appearance"}
        </button>
        {saved && <span role="status" className="text-[12px] text-success-600">Saved.</span>}
        {error && <span role="alert" className="text-[12px] text-danger-600">{error}</span>}
      </div>
    </form>
  );
}
