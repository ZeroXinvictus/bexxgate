"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";

export interface SettingsView {
  logRetentionHours: number;
  defaultStrategy: "priority" | "round-robin" | "least-used";
  fallbackOn429: boolean;
  fallbackOn5xx: boolean;
  requestTimeoutMs: number;
  publicBaseUrl: string;
 instanceName?: string;
 timezone?: string;
 defaultLocale?: "en" | "id";
 idleTimeoutMinutes?: number;
 uiDensity?: "comfortable" | "compact";
 reduceMotion?: boolean;
 showNavDescriptions?: boolean;
}

export function SettingsForm({ initial }: { initial: SettingsView }) {
  const router = useRouter();
  const [retention, setRetention] = useState(String(initial.logRetentionHours));
  const [strategy, setStrategy] = useState(initial.defaultStrategy);
  const [on429, setOn429] = useState(initial.fallbackOn429);
  const [on5xx, setOn5xx] = useState(initial.fallbackOn5xx);
  const [timeout, setTimeout_] = useState(String(initial.requestTimeoutMs));
  const [baseUrl, setBaseUrl] = useState(initial.publicBaseUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const retentionNum = Number(retention);
    const timeoutNum = Number(timeout);
    if (!Number.isFinite(retentionNum) || retentionNum < 1 || retentionNum > 8760) {
      setError("Retention must be between 1 and 8760 hours.");
      return;
    }
    if (!Number.isFinite(timeoutNum) || timeoutNum < 1000 || timeoutNum > 900000) {
      setError("Timeout must be between 1000 and 900000 milliseconds.");
      return;
    }
    if (baseUrl.trim() && !/^https?:\/\/[^\s]+$/i.test(baseUrl.trim())) {
      setError("Public base URL must start with http:// or https://, or stay empty.");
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
          logRetentionHours: Math.floor(retentionNum),
          defaultStrategy: strategy,
          fallbackOn429: on429,
          fallbackOn5xx: on5xx,
          requestTimeoutMs: Math.floor(timeoutNum),
          publicBaseUrl: baseUrl.trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || "The server rejected the settings.");
        return;
      }
      setSaved(true);
      router.refresh();
      setTimeout(() => setSaved(false), 4000);
    } catch {
      setError("Network error while saving.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <fieldset className="card p-4" disabled={busy}>
        <legend className="px-1 text-[13px] font-semibold text-ink-900">Logs and retention</legend>
        <p className="mt-1 text-[11.5px] leading-relaxed text-ink-500">
          Rows older than the window are dropped the next time the store writes.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="retention" className="field-label">Retention, hours</label>
            <input id="retention" className="input" type="number" min={1} max={8760} value={retention} onChange={(e) => setRetention(e.target.value)} />
          </div>
          <div>
            <label htmlFor="timeout" className="field-label">Provider timeout, ms</label>
            <input id="timeout" className="input" type="number" min={1000} max={900000} step={1000} value={timeout} onChange={(e) => setTimeout_(e.target.value)} />
          </div>
        </div>
      </fieldset>

      <fieldset className="card p-4" disabled={busy}>
        <legend className="px-1 text-[13px] font-semibold text-ink-900">Routing defaults</legend>
        <p className="mt-1 text-[11.5px] leading-relaxed text-ink-500">
          Used for new combos. Each combo can override the strategy on its own page.
        </p>
        <div className="mt-3 space-y-2">
          {[
            { value: "priority", label: "Priority", detail: "Try lanes in the order they are listed." },
            { value: "round-robin", label: "Round robin", detail: "Rotate lanes so usage spreads evenly." },
            { value: "least-used", label: "Least used", detail: "Prefer the lane with the oldest last use." },
          ].map((option) => (
            <label key={option.value} className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-md border border-line-subtle px-3 py-2 transition-colors duration-fast ease-out hover:border-brand-300">
              <input
                type="radio"
                name="strategy"
                value={option.value}
                checked={strategy === option.value}
                onChange={() => setStrategy(option.value as SettingsView["defaultStrategy"])}
                className="mt-1 h-3.5 w-3.5 accent-[var(--brand-600)]"
              />
              <span>
                <span className="block text-[12.5px] font-medium text-ink-900">{option.label}</span>
                <span className="block text-[11px] text-ink-500">{option.detail}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="mt-3 space-y-2">
          <label className="flex min-h-[44px] items-center gap-2.5 text-[12.5px] text-ink-800">
            <input type="checkbox" checked={on429} onChange={(e) => setOn429(e.target.checked)} className="h-4 w-4 accent-[var(--brand-600)]" />
            Fall back when a provider answers 429
          </label>
          <label className="flex min-h-[44px] items-center gap-2.5 text-[12.5px] text-ink-800">
            <input type="checkbox" checked={on5xx} onChange={(e) => setOn5xx(e.target.checked)} className="h-4 w-4 accent-[var(--brand-600)]" />
            Fall back when a provider answers 5xx
          </label>
        </div>
      </fieldset>

      <fieldset className="card p-4" disabled={busy}>
        <legend className="px-1 text-[13px] font-semibold text-ink-900">Public address</legend>
        <p className="mt-1 text-[11.5px] leading-relaxed text-ink-500">
          Used only to render copy-ready snippets in the console. It is not used for routing.
        </p>
        <div className="mt-3">
          <label htmlFor="base-url" className="field-label">Base URL</label>
          <input id="base-url" className="input font-mono text-[12.5px]" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://gateway.example.com" />
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-sm border px-2.5 py-2 text-[12px]" style={{ borderColor: "#f2c8c3", background: "var(--danger-50)", color: "var(--danger-700)" }}>
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {saved && (
          <span className="badge badge-success" role="status">
            <Icon name="check" size={11} />
            Settings saved
          </span>
        )}
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? <Icon name="loader-circle" size={14} className="animate-spin" /> : <Icon name="check" size={14} />}
          Save settings
        </button>
      </div>
    </form>
  );
}
