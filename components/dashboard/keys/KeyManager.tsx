"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Dialog, useDialog } from "@/components/ui/Dialog";
import { plural } from "@/lib/plural";
import { CopyButton } from "@/components/ui/CopyButton";

export interface KeyView {
  id: string;
  name: string;
  masked: string;
  createdAt: number;
  lastUsedAt: number;
  requestsUsed: number;
  requestsLimit: number;
  tokensUsed: number;
  tokensLimit: number;
  budgetUsed: number;
  budgetLimitUsd: number;
  allowedModels: string[];
  revoked: boolean;
  rpm: number;
}

function pct(used: number, limit: number): number {
  if (limit <= 0) return 0;
  return Math.min(100, (used / limit) * 100);
}

function usageTone(used: number, limit: number): string {
  if (limit <= 0) return "var(--brand-500)";
  const ratio = used / limit;
  if (ratio >= 0.9) return "var(--danger-500)";
  if (ratio >= 0.7) return "var(--warning-500)";
  return "var(--brand-500)";
}

function UsageBar({ used, limit, label }: { used: number; limit: number; label: string }) {
  if (limit <= 0) {
    return (
      <p className="text-[11px] text-ink-500">
        <span className="mono-num text-ink-700">{used.toLocaleString("en-US")}</span> {label} used, no cap
      </p>
    );
  }
  const value = pct(used, limit);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="text-ink-500">{label}</span>
        <span className="mono-num text-ink-700">
          {used.toLocaleString("en-US")} / {limit.toLocaleString("en-US")}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--surface-inset)" }}>
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, value)}%`, background: usageTone(used, limit) }} />
      </div>
    </div>
  );
}

function KeyForm() {
  const router = useRouter();
  const { close } = useDialog();
  const [name, setName] = useState("");
  const [requestsLimit, setRequestsLimit] = useState("");
  const [tokensLimit, setTokensLimit] = useState("");
  const [budgetLimitUsd, setBudgetLimitUsd] = useState("");
  const [rpm, setRpm] = useState("");
  const [allowedModels, setAllowedModels] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setError("Give the key a name so you can tell it apart later.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          requestsLimit: Number(requestsLimit) || 0,
          tokensLimit: Number(tokensLimit) || 0,
          budgetLimitUsd: Number(budgetLimitUsd) || 0,
          rpm: Number(rpm) || 0,
          allowedModels: allowedModels
            .split(",")
            .map((m) => m.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || "The server rejected the key.");
        return;
      }
      setSecret(json.secret);
      router.refresh();
    } catch {
      setError("Network error while creating the key.");
    } finally {
      setBusy(false);
    }
  }

  if (secret) {
    return (
      <div className="space-y-4">
        <div className="rounded-md border px-3 py-3" style={{ borderColor: "#bfe4d7", background: "var(--success-50)" }}>
          <p className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: "var(--success-700)" }}>
            <Icon name="circle-check" size={14} />
            Key created. Copy it now.
          </p>
          <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: "var(--success-700)" }}>
            The full secret is not stored in a readable form anywhere in the console. If it is
            lost, create a new key.
          </p>
        </div>
        <div className="flex flex-col gap-2 rounded-md border border-line-strong bg-surface-inset p-3 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 break-all font-mono text-[12px] text-ink-800">{secret}</code>
          <CopyButton value={secret} />
        </div>
        <div className="flex justify-end">
          <button type="button" className="btn btn-primary btn-sm" onClick={close}>
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="key-name" className="field-label">
          Name
        </label>
        <input id="key-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Production app" disabled={busy} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="key-requests" className="field-label">
            Request cap
          </label>
          <input id="key-requests" className="input" type="number" min={0} value={requestsLimit} onChange={(e) => setRequestsLimit(e.target.value)} placeholder="0 = unlimited" disabled={busy} />
        </div>
        <div>
          <label htmlFor="key-tokens" className="field-label">
            Token cap
          </label>
          <input id="key-tokens" className="input" type="number" min={0} value={tokensLimit} onChange={(e) => setTokensLimit(e.target.value)} placeholder="0 = unlimited" disabled={busy} />
        </div>
        <div>
          <label htmlFor="key-budget" className="field-label">
            Budget cap, USD
          </label>
          <input id="key-budget" className="input" type="number" min={0} step="0.01" value={budgetLimitUsd} onChange={(e) => setBudgetLimitUsd(e.target.value)} placeholder="0 = unlimited" disabled={busy} />
        </div>
        <div>
          <label htmlFor="key-rpm" className="field-label">
            Requests per minute
          </label>
          <input id="key-rpm" className="input" type="number" min={0} value={rpm} onChange={(e) => setRpm(e.target.value)} placeholder="0 = unlimited" disabled={busy} />
        </div>
      </div>

      <div>
        <label htmlFor="key-models" className="field-label">
          Model allowlist
        </label>
        <input id="key-models" className="input font-mono text-[12.5px]" value={allowedModels} onChange={(e) => setAllowedModels(e.target.value)} placeholder="bexx/fast, bexx/smart" disabled={busy} />
        <p className="field-hint">Comma separated virtual model names. Empty means every model is allowed.</p>
      </div>

      {error && (
        <p role="alert" className="rounded-sm border px-2.5 py-2 text-[12px]" style={{ borderColor: "#f2c8c3", background: "var(--danger-50)", color: "var(--danger-700)" }}>
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 border-t border-line-subtle pt-3">
        <button type="button" className="btn btn-secondary btn-sm" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? <Icon name="loader-circle" size={14} className="animate-spin" /> : <Icon name="key-round" size={14} />}
          Create key
        </button>
      </div>
    </form>
  );
}

function EditKey({ apiKey }: { apiKey: KeyView }) {
  const router = useRouter();
  const { close } = useDialog();
  const [name, setName] = useState(apiKey.name);
  const [requestsLimit, setRequestsLimit] = useState(String(apiKey.requestsLimit));
  const [tokensLimit, setTokensLimit] = useState(String(apiKey.tokensLimit));
  const [budgetLimitUsd, setBudgetLimitUsd] = useState(String(apiKey.budgetLimitUsd));
  const [rpm, setRpm] = useState(String(apiKey.rpm));
  const [allowedModels, setAllowedModels] = useState(apiKey.allowedModels.join(", "));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/keys/${apiKey.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || apiKey.name,
          requestsLimit: Number(requestsLimit) || 0,
          tokensLimit: Number(tokensLimit) || 0,
          budgetLimitUsd: Number(budgetLimitUsd) || 0,
          rpm: Number(rpm) || 0,
          allowedModels: allowedModels.split(",").map((m) => m.trim()).filter(Boolean),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || "Save failed.");
        return;
      }
      close();
      router.refresh();
    } catch {
      setError("Network error while saving.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor={`key-name-${apiKey.id}`} className="field-label">
          Name
        </label>
        <input id={`key-name-${apiKey.id}`} className="input" value={name} onChange={(e) => setName(e.target.value)} disabled={busy} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { id: "requests", label: "Request cap", value: requestsLimit, set: setRequestsLimit, min: 0, step: "1" },
          { id: "tokens", label: "Token cap", value: tokensLimit, set: setTokensLimit, min: 0, step: "1" },
          { id: "budget", label: "Budget cap, USD", value: budgetLimitUsd, set: setBudgetLimitUsd, min: 0, step: "0.01" },
          { id: "rpm", label: "Requests per minute", value: rpm, set: setRpm, min: 0, step: "1" },
        ].map((field) => (
          <div key={field.id}>
            <label htmlFor={`key-${field.id}-${apiKey.id}`} className="field-label">
              {field.label}
            </label>
            <input
              id={`key-${field.id}-${apiKey.id}`}
              className="input"
              type="number"
              min={field.min}
              step={field.step}
              value={field.value}
              onChange={(e) => field.set(e.target.value)}
              disabled={busy}
            />
          </div>
        ))}
      </div>
      <div>
        <label htmlFor={`key-models-${apiKey.id}`} className="field-label">
          Model allowlist
        </label>
        <input id={`key-models-${apiKey.id}`} className="input font-mono text-[12.5px]" value={allowedModels} onChange={(e) => setAllowedModels(e.target.value)} disabled={busy} />
      </div>
      {error && <p role="alert" className="text-[12px]" style={{ color: "var(--danger-700)" }}>{error}</p>}
      <div className="flex justify-end gap-2 border-t border-line-subtle pt-3">
        <button type="button" className="btn btn-secondary btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? <Icon name="loader-circle" size={14} className="animate-spin" /> : <Icon name="check" size={14} />}
          Save key
        </button>
      </div>
    </form>
  );
}

function DeleteKey({ apiKey }: { apiKey: KeyView }) {
  const router = useRouter();
  const { close } = useDialog();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/keys/${apiKey.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || "Delete failed.");
        return;
      }
      close();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] leading-relaxed text-ink-700">
        Deleting <strong className="font-medium text-ink-900">{apiKey.name}</strong> removes its
        usage counters with it. Requests already logged keep the key id for reference.
      </p>
      {error && <p role="alert" className="text-[12px]" style={{ color: "var(--danger-700)" }}>{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={close} disabled={busy}>Keep key</button>
        <button type="button" className="btn btn-danger btn-sm" onClick={remove} disabled={busy}>
          <Icon name="trash" size={14} />
          {busy ? "Deleting" : "Delete key"}
        </button>
      </div>
    </div>
  );
}

function KeyRow({ apiKey }: { apiKey: KeyView }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggleRevoked() {
    setBusy(true);
    try {
      await fetch(`/api/admin/keys/${apiKey.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ revoked: !apiKey.revoked }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="card p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13.5px] font-medium text-ink-900">{apiKey.name}</span>
            {apiKey.revoked ? (
              <span className="badge badge-danger"><Icon name="circle-x" size={11} />revoked</span>
            ) : (
              <span className="badge badge-success"><span className="status-dot" style={{ background: "var(--success-500)" }} />active</span>
            )}
            {apiKey.rpm > 0 && <span className="badge badge-info font-mono text-[10.5px]">{apiKey.rpm} rpm</span>}
          </div>
          <p className="mt-1 font-mono text-[11.5px] text-ink-500">{apiKey.masked}</p>
          <p className="mt-0.5 text-[11px] text-ink-400">
            Created {new Date(apiKey.createdAt).toLocaleDateString("en-GB")} ·{" "}
            {apiKey.lastUsedAt ? `last used ${new Date(apiKey.lastUsedAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}` : "never used"}
          </p>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            <UsageBar used={apiKey.requestsUsed} limit={apiKey.requestsLimit} label="requests" />
            <UsageBar used={apiKey.tokensUsed} limit={apiKey.tokensLimit} label="tokens" />
            <UsageBar used={apiKey.budgetUsed} limit={apiKey.budgetLimitUsd} label="USD" />
            <div>
              <p className="text-[11px] text-ink-500">Allowlist</p>
              <p className="truncate font-mono text-[11px] text-ink-700">
                {apiKey.allowedModels.length === 0 ? "all models" : apiKey.allowedModels.join(", ")}
              </p>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button type="button" onClick={toggleRevoked} className="btn btn-ghost btn-sm" aria-pressed={apiKey.revoked} disabled={busy}>
            <Icon name="power" size={13} />
            {apiKey.revoked ? "Restore" : "Revoke"}
          </button>
          <Dialog
            trigger={<><Icon name="pencil" size={13} />Limits</>}
            triggerClassName="btn btn-ghost btn-sm"
            title={`Limits for ${apiKey.name}`}
            description="Lowering a cap below current usage blocks the next request immediately."
          >
            <EditKey apiKey={apiKey} />
          </Dialog>
          <Dialog
            trigger={<Icon name="trash" size={13} />}
            triggerAriaLabel={`Delete ${apiKey.name}`}
            triggerClassName="btn btn-ghost btn-sm"
            title="Delete API key"
          >
            <DeleteKey apiKey={apiKey} />
          </Dialog>
        </div>
      </div>
    </li>
  );
}

export function KeyManager({ keys }: { keys: KeyView[] }) {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-ink-500">
          {keys.length === 0 ? "No client key yet." : `${plural(keys.length, "key")}, ${keys.filter((k) => !k.revoked).length} active.`}
        </p>
        <Dialog
          trigger={<><Icon name="plus" size={14} />Create key</>}
          triggerClassName="btn btn-primary btn-sm"
          title="Create API key"
          description="Limits are enforced before the upstream call, so a blocked request costs nothing."
        >
          <KeyForm />
        </Dialog>
      </div>

      {keys.length === 0 ? (
        <div className="card grid place-items-center border-dashed px-4 py-14 text-center">
          <span className="grid h-10 w-10 place-items-center rounded-md" style={{ background: "var(--brand-50)", color: "var(--brand-700)" }}>
            <Icon name="key-round" size={18} />
          </span>
          <h2 className="mt-3 text-[14px] font-semibold text-ink-900">No client keys</h2>
          <p className="mt-1 max-w-[44ch] text-[12px] leading-relaxed text-ink-500">
            Create a key for each app that calls the gateway. The secret appears once, at
            creation, and then only its mask is stored.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {keys.map((k) => (
            <KeyRow key={k.id} apiKey={k} />
          ))}
        </ul>
      )}
    </>
  );
}
