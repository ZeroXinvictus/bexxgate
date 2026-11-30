"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";

interface SessionRow {
  id: string;
  user: string;
  user_agent: string;
  ip: string;
  created_at: number;
  last_active: number;
  current: boolean;
}

function parseUserAgent(ua: string): string {
  if (!ua) return "unknown";
  const m = ua.match(/(Chrome|Firefox|Safari|Edge|Opera)\/([\d.]+)/);
  if (m) return m[1] + " " + m[2];
  return ua.slice(0, 40);
}

export function SecurityPanel() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  function strength(pwd: string): { label: string; color: string; bar: number } {
    if (!pwd) return { label: "empty", color: "var(--ink-400)", bar: 0 };
    let score = 0;
    if (pwd.length >= 8) score++;
    if (pwd.length >= 12) score++;
    if (/[A-Z]/.test(pwd)) score++;
    if (/[a-z]/.test(pwd)) score++;
    if (/[0-9]/.test(pwd)) score++;
    if (/[^A-Za-z0-9]/.test(pwd)) score++;
    if (score <= 2) return { label: "weak", color: "var(--danger-500)", bar: 33 };
    if (score <= 4) return { label: "ok", color: "var(--warning-500)", bar: 66 };
    return { label: "strong", color: "var(--success-500)", bar: 100 };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setMsg(null);
    if (!current || !next || next !== confirm) {
      setError("Passwords must match and all fields must be filled.");
      return;
    }
    if (next.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ current, next }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || "Could not update password.");
        return;
      }
      setMsg(json?.message || "Password changed. Other sessions were revoked.");
      setCurrent("");
      setNext("");
      setConfirm("");
      setTimeout(() => setMsg(null), 6000);
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function loadSessions() {
    setLoadingSessions(true);
    try {
      const res = await fetch("/api/auth/sessions");
      const json = await res.json().catch(() => null);
      setSessions(json?.sessions || []);
    } catch {}
    setLoadingSessions(false);
  }

  async function revoke(id: string) {
    await fetch(`/api/auth/sessions/${id}`, { method: "DELETE" });
    loadSessions();
  }

  async function logoutAll() {
    await fetch("/api/auth/logout-all", { method: "POST" });
    loadSessions();
  }

  const st = strength(next);

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="card p-4" noValidate>
        <fieldset disabled={busy}>
          <legend className="px-1 text-[13px] font-semibold text-ink-900">Change admin password</legend>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ink-500">
            Changing the password revokes every other session. You keep this one.
          </p>

          <div className="mt-3 space-y-3">
            <div>
              <label htmlFor="pw-cur" className="field-label">Current password</label>
              <div className="relative">
                <input
                  id="pw-cur"
                  className="input pr-10"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="btn btn-ghost btn-sm absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px]"
                  aria-label={show ? "Hide" : "Show"}
                >
                  <Icon name={show ? "circle-x" : "eye"} size={14} />
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="pw-next" className="field-label">New password</label>
              <input
                id="pw-next"
                className="input"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
              {next && (
                <div className="mt-1.5">
                  <div className="h-1 overflow-hidden rounded-xs bg-surface-inset">
                    <div className="h-full transition-all" style={{ width: `${st.bar}%`, background: st.color }} />
                  </div>
                  <p className="mt-0.5 text-[10.5px] font-mono" style={{ color: st.color }}>
                    {st.label}
                  </p>
                </div>
              )}
            </div>
            <div>
              <label htmlFor="pw-confirm" className="field-label">Confirm new password</label>
              <input
                id="pw-confirm"
                className="input"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              {confirm && confirm !== next && (
                <p className="mt-1 text-[11px]" style={{ color: "var(--danger-700)" }}>
                  Passwords do not match yet.
                </p>
              )}
            </div>
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="mt-3 rounded-sm border px-2.5 py-2 text-[12px]" style={{ borderColor: "#f2c8c3", background: "var(--danger-50)", color: "var(--danger-700)" }}>
            {error}
          </p>
        )}
        {msg && (
          <p role="status" className="mt-3 rounded-sm border px-2.5 py-2 text-[12px]" style={{ borderColor: "#bfe4d7", background: "var(--success-50)", color: "var(--success-700)" }}>
            {msg}
          </p>
        )}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {busy ? <Icon name="loader-circle" size={13} className="animate-spin" /> : <Icon name="check" size={13} />}
            Update password
          </button>
        </div>
      </form>

      <section className="card p-4" aria-labelledby="sessions-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="sessions-title" className="text-[13px] font-semibold text-ink-900">
            Active sessions
          </h2>
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={loadSessions} disabled={loadingSessions}>
              <Icon name="refresh-cw" size={13} className={loadingSessions ? "animate-spin" : ""} />
              Refresh
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={logoutAll}>
              <Icon name="log-out" size={13} />
              Log out all devices
            </button>
          </div>
        </div>

        {sessions.length === 0 ? (
          <p className="mt-3 text-[12px] text-ink-500">
            {loadingSessions ? "Loading sessions…" : "No active sessions. Sign in from another device to see one here."}
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto" role="region" aria-label="Active sessions" tabIndex={0}>
            <table className="data-table w-full text-[12px]">
              <thead>
                <tr>
                  <th scope="col" className="text-left">User</th>
                  <th scope="col" className="text-left">Device</th>
                  <th scope="col" className="text-left">IP</th>
                  <th scope="col" className="text-left">Last active</th>
                  <th scope="col" className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="font-mono text-[11.5px]">
                      {s.user}
                      {s.current && (
                        <span className="badge badge-success ml-2 text-[10px]">this device</span>
                      )}
                    </td>
                    <td>{parseUserAgent(s.user_agent)}</td>
                    <td className="font-mono text-[11.5px]">{s.ip}</td>
                    <td>{new Date(s.last_active).toLocaleString("en-GB")}</td>
                    <td className="text-right">
                      {!s.current && (
                        <button type="button" className="btn btn-ghost btn-sm min-h-[36px]" onClick={() => revoke(s.id)}>
                          <Icon name="x" size={12} />
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
