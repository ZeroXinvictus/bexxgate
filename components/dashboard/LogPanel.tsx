"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";

export function LogPanel({ initial }: { initial: number }) {
  const [retention, setRetention] = useState(String(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const n = Number(retention);
    if (!Number.isFinite(n) || n < 1 || n > 8760) {
      setError("Retention must be between 1 and 8760 hours.");
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ logRetentionHours: Math.floor(n) }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || "Failed to save.");
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 4000);
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card p-4" noValidate>
      <fieldset disabled={busy}>
        <legend className="px-1 text-[13px] font-semibold text-ink-900">Request log retention</legend>
        <p className="mt-1 text-[11.5px] leading-relaxed text-ink-500">
          Rows older than the window are dropped the next time the store writes. The console file
          follows the same window.
        </p>
        <div className="mt-3">
          <label htmlFor="log-retention" className="field-label">Retention, hours</label>
          <input
            id="log-retention"
            className="input"
            type="number"
            min={1}
            max={8760}
            value={retention}
            onChange={(e) => setRetention(e.target.value)}
          />
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="mt-3 rounded-sm border px-2.5 py-2 text-[12px]" style={{ borderColor: "#f2c8c3", background: "var(--danger-50)", color: "var(--danger-700)" }}>
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {saved && (
          <span className="badge badge-success" role="status">
            <Icon name="check" size={11} />
            Saved
          </span>
        )}
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? <Icon name="loader-circle" size={14} className="animate-spin" /> : <Icon name="check" size={14} />}
          Save retention
        </button>
      </div>
    </form>
  );
}
