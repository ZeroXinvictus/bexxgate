"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { useLocale } from "@/components/i18n/LocaleProvider";

type LogLevel = "debug" | "info" | "warn" | "error";
type LogSource = "gateway" | "router" | "provider" | "proxy" | "auth" | "backup" | "system";

interface LogRecord {
  ts: number;
  level: LogLevel;
  source: LogSource;
  message: string;
  fields?: Record<string, unknown>;
  id?: string;
}

interface ConsoleSettingsView {
  minLevel: LogLevel;
  retentionHours: number;
  bufferLines: number;
  filePath: string;
}

const LEVEL_COLOR: Record<LogLevel, { bg: string; fg: string; dot: string }> = {
  debug: { bg: "transparent", fg: "var(--ink-500)", dot: "var(--ink-400)" },
  info: { bg: "var(--info-50)", fg: "var(--info-700)", dot: "var(--info-500)" },
  warn: { bg: "var(--warning-50)", fg: "var(--warning-700)", dot: "var(--warning-500)" },
  error: { bg: "var(--danger-50)", fg: "var(--danger-700)", dot: "var(--danger-500)" },
};

const SOURCES: LogSource[] = ["gateway", "router", "provider", "proxy", "auth", "backup", "system"];
const LEVELS: LogLevel[] = ["debug", "info", "warn", "error"];

function formatTime(ts: number): string {
  const d = new Date(ts);
  return (
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) +
    " " +
    d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
  );
}

export function ConsoleClient() {
  const [records, setRecords] = useState<LogRecord[]>([]);
  const [level, setLevel] = useState<LogLevel>("debug");
  const [sources, setSources] = useState<LogSource[]>(SOURCES);
  const [query, setQuery] = useState("");
  const [paused, setPaused] = useState(false);
  const [settings, setSettings] = useState<ConsoleSettingsView | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const autoScrollRef = useRef(true);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const { t } = useLocale();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const minIdx = LEVELS.indexOf(level);
    return records.filter((r) => {
      if (LEVELS.indexOf(r.level) < minIdx) return false;
      if (!sources.includes(r.source)) return false;
      if (q) {
        const haystack = (r.message + " " + JSON.stringify(r.fields || {})).toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [records, level, sources, query]);

  useEffect(() => {
    fetch("/api/console/history")
      .then((r) => r.json())
      .then((j) => setRecords(j.records || []))
      .catch(() => {});
    fetch("/api/console/settings")
      .then((r) => r.json())
      .then(setSettings)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const es = new EventSource("/api/console/stream");
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.hello) return;
        if (!pausedRef.current) {
          setRecords((prev) => {
            const next = prev.length >= 5000 ? prev.slice(-2500) : prev;
            next.push(data);
            return next;
          });
        }
      } catch {}
    };
    return () => es.close();
  }, []);

  useEffect(() => {
    if (autoScrollRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [filtered.length]);

  const toggleSource = useCallback((s: LogSource) => {
    setSources((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }, []);

  const clearDisplay = useCallback(async () => {
    await fetch("/api/console", { method: "DELETE" });
    setRecords([]);
  }, []);

  const download = useCallback(() => {
    window.open("/api/console/download", "_blank");
  }, []);

  const saveSettings = useCallback(async () => {
    if (!settings) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      const res = await fetch("/api/console/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(settings),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setSaveMsg(json?.error?.message || "Failed to save settings.");
        return;
      }
      setDirty(false);
      setSaveMsg("Saved.");
      setTimeout(() => setSaveMsg(null), 4000);
    } catch {
      setSaveMsg("Network error.");
    } finally {
      setSaving(false);
    }
  }, [settings]);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t("console.title")}</h1>
          <p className="mt-0.5 max-w-[60ch] text-[12.5px] leading-relaxed text-ink-500">
            {t("console.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPaused((p) => !p)}>
            <Icon name={paused ? "play" : "pause"} size={14} />
            {paused ? t("console.resume") : t("console.pause")}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearDisplay}>
            <Icon name="trash" size={14} />
            Clear
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={download}>
            <Icon name="download" size={14} />
            Download
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSettingsOpen(true)}>
            <Icon name="sliders-horizontal" size={14} />
            Settings
          </button>
        </div>
      </header>

      <div className="card flex flex-col overflow-hidden shadow-e2" style={{ height: "calc(100dvh - 200px)" }}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line-subtle px-3 py-2.5">
          <div className="flex items-center gap-1.5 rounded-sm border border-line-subtle bg-surface-inset px-1.5 py-0.5">
            <span className="font-mono text-[10.5px] text-ink-400">{t("console.level")}</span>
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLevel(l)}
                className={
                  "rounded-xs px-1.5 py-0.5 text-[11px] font-mono transition-colors " +
                  (level === l ? "bg-brand-600 text-white" : "text-ink-600 hover:bg-surface-card")
                }
                aria-pressed={level === l}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 rounded-sm border border-line-subtle bg-surface-inset px-1.5 py-0.5">
            <span className="font-mono text-[10.5px] text-ink-400">{t("console.source")}</span>
            {SOURCES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggleSource(s)}
                className={
                  "rounded-xs px-1.5 py-0.5 text-[11px] font-mono transition-colors " +
                  (sources.includes(s) ? "bg-brand-600 text-white" : "text-ink-500 hover:bg-surface-card")
                }
                aria-pressed={sources.includes(s)}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="relative ml-auto flex min-w-[160px] flex-1 items-center">
            <Icon name="search" size={13} className="pointer-events-none absolute left-2 text-ink-400" />
            <input
              className="input h-8 pl-7"
              placeholder={t("console.search")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t("console.search")}
            />
          </div>
        </div>

        <div
          ref={scrollRef}
          className="overflow-auto px-3 py-2 font-mono text-[11.5px] leading-relaxed"
          onScroll={(e) => {
            const el = e.currentTarget;
            autoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
          }}
        >
          {filtered.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-[13px] font-medium text-ink-700">{t("console.no_lines_match")}</p>
              <p className="mt-1 text-[11.5px] text-ink-500">{t("console.widen_hint")}</p>
            </div>
          ) : (
            filtered.map((r, i) => {
              const c = LEVEL_COLOR[r.level];
              const key = r.id ? `${r.id}-${i}` : `${r.ts}-${i}`;
              return (
                <div
                  key={key}
                  className="grid grid-cols-[72px_48px_64px_1fr] items-start gap-2 border-b border-line-subtle/60 py-1 last:border-b-0"
                  style={{
                    backgroundColor:
                      r.level === "error"
                        ? "color-mix(in srgb, var(--danger-50) 40%, transparent)"
                        : "transparent",
                  }}
                >
                  <span className="text-ink-400">{formatTime(r.ts)}</span>
                  <span
                    className="rounded-xs px-1 text-center font-medium uppercase text-[10px]"
                    style={{ color: c.fg, background: c.bg, border: `1px solid color-mix(in srgb, ${c.dot} 30%, transparent)` }}
                  >
                    {r.level}
                  </span>
                  <span className="text-ink-500">{r.source}</span>
                  <span className="min-w-0 break-words text-ink-800">
                    {r.message}
                    {r.fields && Object.keys(r.fields).length > 0 && (
                      <span className="ml-2 inline-block rounded-xs bg-surface-inset px-1.5 py-0.5 text-[10.5px] text-ink-500">
                        {JSON.stringify(r.fields)}
                      </span>
                    )}
                  </span>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line-subtle px-3 py-1.5 text-[11px] text-ink-500">
          <span className="font-mono">{filtered.length} of {records.length} line(s)</span>
          <span className="font-mono">{paused ? t("console.paused") : t("console.live")}</span>
        </div>
      </div>

      {settingsOpen && settings && (
        <div
          className="fixed inset-0 z-overlay flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cs-title"
        >
          <div className="absolute inset-0" style={{ background: "rgba(13,23,38,0.42)" }} onClick={() => setSettingsOpen(false)} />
          <div className="relative w-full max-w-md rounded-lg border border-line-subtle bg-surface-card shadow-e4">
            <div className="flex items-start justify-between gap-4 border-b border-line-subtle px-5 py-4">
              <div>
                <h2 id="cs-title" className="font-display text-[17px] font-semibold text-ink-900">
                  Console settings
                </h2>
                <p className="mt-1 text-[12px] text-ink-500">{t("console.applied_note")}</p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="btn btn-ghost btn-sm -mr-1"
                aria-label={t("console.close")}
              >
                <Icon name="x" size={17} />
              </button>
            </div>
            <div className="space-y-3 px-5 py-4">
              <div>
                <label htmlFor="cs-min" className="field-label">{t("console.minimum_level")}</label>
                <select
                  id="cs-min"
                  className="select"
                  value={settings.minLevel}
                  onChange={(e) => {
                    setSettings({ ...settings, minLevel: e.target.value as LogLevel });
                    setDirty(true);
                  }}
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cs-ret" className="field-label">{t("console.retention_hours")}</label>
                <input
                  id="cs-ret"
                  type="number"
                  min={1}
                  max={8760}
                  className="input"
                  value={settings.retentionHours}
                  onChange={(e) => {
                    setSettings({ ...settings, retentionHours: Number(e.target.value) });
                    setDirty(true);
                  }}
                />
              </div>
              <div>
                <label htmlFor="cs-buf" className="field-label">{t("console.buffer_lines")}</label>
                <input
                  id="cs-buf"
                  type="number"
                  min={50}
                  max={50000}
                  className="input"
                  value={settings.bufferLines}
                  onChange={(e) => {
                    setSettings({ ...settings, bufferLines: Number(e.target.value) });
                    setDirty(true);
                  }}
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-line-subtle px-5 py-3">
              <span className="text-[11.5px]" role="status">
                {saveMsg}
              </span>
              <div className="flex items-center gap-2">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSettingsOpen(false)}>
                  Close
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={saveSettings} disabled={saving || !dirty}>
                  {saving ? <Icon name="loader-circle" size={13} className="animate-spin" /> : <Icon name="check" size={13} />}
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
