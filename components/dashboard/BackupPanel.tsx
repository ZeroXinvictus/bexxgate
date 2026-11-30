"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useLocale } from "@/components/i18n/LocaleProvider";

interface BackupView {
  id: string;
  file: string;
  createdAt: number;
  size: number;
  checksum: string;
  encrypted: boolean;
  collections: Record<string, number>;
}

interface BackupSettingsView {
  enabled: boolean;
  schedule: "daily" | "weekly";
  hour: number;
  retention: number;
  includeLogs: boolean;
  includeSessions: boolean;
  encrypt: boolean;
  lastRunAt?: number;
  nextRunAt?: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatStamp(ts: number | undefined): string {
  if (!ts) return "not yet";
  return new Date(ts).toISOString().slice(0, 16).replace("T", " ");
}

export function BackupPanel() {
 const { t } = useLocale();
  const router = useRouter();
  const [records, setRecords] = useState<BackupView[]>([]);
  const [settings, setSettings] = useState<BackupSettingsView | null>(null);
  const [nextRun, setNextRun] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/backup", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || t("backup.load_failed"));
        return;
      }
      setRecords(json.data || []);
      setSettings(json.settings);
      setNextRun(json.nextRunAt ?? null);
    } catch {
      setError(t("backup.load_network_error"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function saveSettings(patch: Partial<BackupSettingsView>) {
    if (!settings) return;
    const next = { ...settings, ...patch };
    setSettings(next);
    setBusy("settings");
    setError(null);
    try {
      const res = await fetch("/api/admin/backup/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || t("backup.save_failed"));
        return;
      }
      setSettings(json.settings);
      setNextRun(json.nextRunAt ?? null);
      setNotice("Backup schedule saved.");
    } catch {
      setError(t("backup.save_network_error"));
    } finally {
      setBusy(null);
    }
  }

  async function createNow() {
    setBusy("create");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/backup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || t("backup.create_failed"));
        return;
      }
      setNotice(`Backup ${json.data?.file || ""} written.`);
      await load();
      router.refresh();
    } catch {
      setError(t("backup.create_network_error"));
    } finally {
      setBusy(null);
    }
  }

  async function restore(record: BackupView) {
    if (!window.confirm(`Restore ${record.file}? Current configuration is replaced.`)) return;
    setBusy(record.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/backup/${record.id}/restore`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || t("backup.restore_failed"));
        return;
      }
      setNotice(t("backup.restore_success"));
      router.refresh();
    } catch {
      setError(t("backup.restore_network_error"));
    } finally {
      setBusy(null);
    }
  }

  async function remove(record: BackupView) {
    if (!window.confirm(t("backup.delete_confirm", { file: record.file }))) return;
    setBusy(record.id);
    try {
      const res = await fetch(`/api/admin/backup/${record.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || t("backup.delete_failed"));
        return;
      }
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return <div className="card p-6 text-[12.5px] text-ink-500">Loading backup settings.</div>;
  }

  if (error && !settings) {
    return (
      <div className="card p-6">
        <p role="alert" className="text-[12.5px] text-danger-600">{error}</p>
        <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={() => void load()}>{t("backup.retry")}</button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {(error || notice) && (
        <p
          role={error ? "alert" : "status"}
          className={
            "rounded-md border px-3 py-2 text-[12px] shadow-e1 " +
            (error ? "border-danger-200 bg-danger-50 text-danger-700" : "border-line-subtle bg-surface-card text-ink-700")
          }
        >
          {error || notice}
        </p>
      )}

      <section className="card p-4" aria-labelledby="backup-schedule">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="backup-schedule" className="text-[13px] font-semibold text-ink-900">Scheduled backups</h2>
            <p className="mt-0.5 text-[11.5px] text-ink-500">Last run {formatStamp(settings?.lastRunAt)} · next {formatStamp(nextRun ?? undefined)}</p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={createNow} disabled={busy === "create"}>
            <Icon name="database" size={14} /> {busy === "create" ? t("backup.writing") : t("backup.backup_now")}
          </button>
        </div>

        {settings && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="flex items-center gap-2 text-[12.5px] text-ink-700">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => saveSettings({ enabled: e.target.checked })}
                disabled={busy === "settings"}
              />
              Automatic backups
            </label>
            <div>
              <label className="field-label" htmlFor="backup-schedule-kind">Frequency</label>
              <select
                id="backup-schedule-kind"
                className="select mt-1"
                value={settings.schedule}
                onChange={(e) => saveSettings({ schedule: e.target.value as "daily" | "weekly" })}
                disabled={busy === "settings"}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly, Sunday</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="backup-hour">Hour, UTC</label>
              <input
                id="backup-hour"
                className="input mt-1"
                value={String(settings.hour)}
                onChange={(e) => {
                  const hour = Number(e.target.value);
                  if (Number.isInteger(hour) && hour >= 0 && hour <= 23) saveSettings({ hour });
                }}
                inputMode="numeric"
                disabled={busy === "settings"}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="backup-retention">Keep newest</label>
              <input
                id="backup-retention"
                className="input mt-1"
                value={String(settings.retention)}
                onChange={(e) => {
                  const retention = Number(e.target.value);
                  if (Number.isInteger(retention) && retention >= 1 && retention <= 365) saveSettings({ retention });
                }}
                inputMode="numeric"
                disabled={busy === "settings"}
              />
            </div>
            <label className="flex items-center gap-2 text-[12.5px] text-ink-700">
              <input
                type="checkbox"
                checked={settings.includeLogs}
                onChange={(e) => saveSettings({ includeLogs: e.target.checked })}
                disabled={busy === "settings"}
              />
              Include request logs
            </label>
            <label className="flex items-center gap-2 text-[12.5px] text-ink-700">
              <input
                type="checkbox"
                checked={settings.includeSessions}
                onChange={(e) => saveSettings({ includeSessions: e.target.checked })}
                disabled={busy === "settings"}
              />
              Include admin sessions
            </label>
            <label className="flex items-center gap-2 text-[12.5px] text-ink-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={settings.encrypt}
                onChange={(e) => saveSettings({ encrypt: e.target.checked })}
                disabled={busy === "settings"}
              />
              Encrypt backup payloads with the instance secret
            </label>
          </div>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-ink-500">
          A scheduled run only starts while the server is up. Encrypted backups can only be restored
          on an instance using the same encryption secret.
        </p>
      </section>

      <section className="card overflow-hidden" aria-labelledby="backup-list">
        <div className="flex items-center justify-between gap-2 border-b border-line-subtle px-4 py-3">
          <h2 id="backup-list" className="text-[13px] font-semibold text-ink-900">Stored backups</h2>
          <span className="badge badge-neutral">{records.length}</span>
        </div>
        {records.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <Icon name="database" size={22} className="mx-auto text-ink-300" />
            <p className="mt-2 text-[13px] font-medium text-ink-800">{t("backup.no_backup_yet")}</p>
            <p className="mt-1 text-[12px] text-ink-500">{t("backup.no_backup_hint")}</p>
          </div>
        ) : (
          <ul className="divide-y divide-[color:var(--line-subtle)]">
            {records.map((record) => (
              <li key={record.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[11.5px] text-ink-900">{record.file}</p>
                  <p className="text-[11px] text-ink-500">
                    {formatStamp(record.createdAt)} · {formatBytes(record.size)}
                    {record.encrypted ? " · encrypted" : ""}
                  </p>
                </div>
                <a
                  href={`/api/admin/backup/${record.id}/download`}
                  className="btn btn-secondary btn-sm"
                  aria-label={`Download ${record.file}`}
                >
                  <Icon name="download" size={13} /> Download
                </a>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => restore(record)} disabled={busy === record.id}>
                  Restore
                </button>
                <button type="button" className="btn btn-ghost btn-sm text-danger-600" onClick={() => remove(record)} disabled={busy === record.id} aria-label={`Delete ${record.file}`}>
                  <Icon name="trash-2" size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
