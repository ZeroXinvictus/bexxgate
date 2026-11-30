"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Dialog, useDialog } from "@/components/ui/Dialog";
import { plural } from "@/lib/plural";

export interface ProviderView {
  id: string;
  name: string;
  type: string;
  baseUrl: string;
  headers: Record<string, string>;
  modelIds: string[];
  enabled: boolean;
  coolingDown: boolean;
  cooldownUntil: number;
  keyMasked: string;
  keyPresent: boolean;
  lastTestAt: number | null;
  lastTestOk: boolean | null;
}

const defaultBase: Record<string, string> = {
  openai: "https://api.openai.com",
  anthropic: "https://api.anthropic.com",
  gemini: "https://generativelanguage.googleapis.com",
  custom: "",
};

function parseHeaders(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    if (k && v) out[k] = v;
  }
  return out;
}

function headersToText(headers: Record<string, string>): string {
  return Object.entries(headers)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
}

function ProviderForm({ provider }: { provider?: ProviderView }) {
  const router = useRouter();
  const { close } = useDialog();
  const [name, setName] = useState(provider?.name || "");
  const [type, setType] = useState(provider?.type || "openai");
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl || defaultBase.openai);
  const [apiKey, setApiKey] = useState("");
  const [modelIds, setModelIds] = useState((provider?.modelIds || []).join("\n"));
  const [headers, setHeaders] = useState(provider ? headersToText(provider.headers) : "");
  const [enabled, setEnabled] = useState(provider?.enabled ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const models = modelIds
    .split(/[\n,]/)
    .map((m) => m.trim())
    .filter(Boolean);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;

    if (!name.trim()) return setError("Name is required.");
    if (!provider && !apiKey.trim()) return setError("API key is required for a new provider.");
    if (models.length === 0) return setError("Add at least one model id, one per line.");
    if (!/^https?:\/\/[^\s]+$/i.test(baseUrl.trim())) return setError("Base URL must start with http:// or https://.");

    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        type,
        baseUrl: baseUrl.trim(),
        modelIds: models,
        headers: parseHeaders(headers),
        enabled,
      };
      if (apiKey.trim()) payload.apiKey = apiKey.trim();

      const res = await fetch(provider ? `/api/admin/providers/${provider.id}` : "/api/admin/providers", {
        method: provider ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || "The server rejected the provider.");
        return;
      }
      close();
      router.refresh();
    } catch {
      setError("Network error. The server may be restarting.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="provider-name" className="field-label">
            Display name
          </label>
          <input id="provider-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="OpenAI main" disabled={busy} />
        </div>
        <div>
          <label htmlFor="provider-type" className="field-label">
            Adapter
          </label>
          <select
            id="provider-type"
            className="select"
            value={type}
            disabled={busy}
            onChange={(e) => {
              const next = e.target.value;
              setType(next);
              if (!provider || baseUrl === defaultBase[provider.type]) setBaseUrl(defaultBase[next] || "");
            }}
          >
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="gemini">Google Gemini</option>
            <option value="custom">Custom (OpenAI-compatible)</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="provider-base" className="field-label">
          Base URL
        </label>
        <input
          id="provider-base"
          className="input font-mono text-[12.5px]"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="https://api.example.com"
          disabled={busy}
        />
        <p className="field-hint">No trailing path. The adapter appends /v1/messages, /v1beta/models, or /v1/chat/completions.</p>
      </div>

      <div>
        <label htmlFor="provider-key" className="field-label">
          API key {provider && <span className="font-normal text-ink-400">(leave blank to keep {provider.keyMasked})</span>}
        </label>
        <input
          id="provider-key"
          className="input font-mono text-[12.5px]"
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={provider ? "unchanged" : "sk-..."}
          disabled={busy}
        />
        <p className="field-hint">Stored with AES-256-GCM. The browser only ever receives a masked value.</p>
      </div>

      <div>
        <label htmlFor="provider-models" className="field-label">
          Model ids
        </label>
        <textarea
          id="provider-models"
          className="textarea font-mono text-[12.5px]"
          rows={4}
          value={modelIds}
          onChange={(e) => setModelIds(e.target.value)}
          placeholder={"gpt-4.1-mini\ngpt-4o"}
          disabled={busy}
        />
        <p className="field-hint">One per line or comma separated. {plural(models.length, "model")} detected.</p>
      </div>

      <details className="rounded-md border border-line-subtle bg-surface-inset px-3 py-2">
        <summary className="cursor-pointer text-[12.5px] font-medium text-ink-700">Extra headers (optional)</summary>
        <textarea
          aria-label="Extra headers, one per line as name: value"
          className="textarea mt-2 font-mono text-[12px]"
          rows={3}
          value={headers}
          onChange={(e) => setHeaders(e.target.value)}
          placeholder="x-organization: org_123"
          disabled={busy}
        />
      </details>

      <label className="flex min-h-[32px] items-center gap-2 text-[12.5px] text-ink-700">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={busy} className="h-4 w-4 rounded-xs accent-[var(--brand-600)]" />
        Enabled for routing
      </label>

      {error && (
        <p role="alert" className="rounded-sm border px-2.5 py-2 text-[12px]" style={{ borderColor: "#f2c8c3", background: "var(--danger-50)", color: "var(--danger-700)" }}>
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 border-t border-line-subtle pt-3">
        <button type="button" onClick={close} className="btn btn-secondary btn-sm" disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? <Icon name="loader-circle" size={14} className="animate-spin" /> : <Icon name="check" size={14} />}
          {provider ? "Save changes" : "Add provider"}
        </button>
      </div>
    </form>
  );
}

function DeleteProvider({ provider }: { provider: ProviderView }) {
  const router = useRouter();
  const { close } = useDialog();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/providers/${provider.id}`, { method: "DELETE" });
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
        Removing <strong className="font-medium text-ink-900">{provider.name}</strong> also removes it from every combo. Requests already logged stay in the log.
      </p>
      {error && <p role="alert" className="text-[12px]" style={{ color: "var(--danger-700)" }}>{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={close} disabled={busy}>
          Keep provider
        </button>
        <button type="button" className="btn btn-danger btn-sm" onClick={remove} disabled={busy}>
          <Icon name="trash" size={14} />
          {busy ? "Removing" : "Remove provider"}
        </button>
      </div>
    </div>
  );
}

function ProviderActions({ provider }: { provider: ProviderView }) {
  const router = useRouter();
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; latencyMs: number; models: string[] } | null>(null);
  const [toggling, setToggling] = useState(false);

  async function test() {
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch(`/api/admin/providers/${provider.id}/test`, { method: "POST" });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setResult({ ok: false, message: json?.error?.message || "Test failed.", latencyMs: 0, models: [] });
        return;
      }
      setResult({
        ok: json.result.ok,
        message: json.result.message,
        latencyMs: json.result.latencyMs,
        models: json.result.models || [],
      });
      router.refresh();
    } catch {
      setResult({ ok: false, message: "Network error during test.", latencyMs: 0, models: [] });
    } finally {
      setTesting(false);
    }
  }

  async function toggle() {
    setToggling(true);
    try {
      await fetch(`/api/admin/providers/${provider.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: !provider.enabled }),
      });
      router.refresh();
    } finally {
      setToggling(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={test} className="btn btn-secondary btn-sm" disabled={testing}>
          <Icon name={testing ? "loader-circle" : "zap"} size={13} className={testing ? "animate-spin" : ""} />
          {testing ? "Testing" : "Test"}
        </button>
        <button
          type="button"
          onClick={toggle}
          className="btn btn-ghost btn-sm"
          aria-pressed={provider.enabled}
          disabled={toggling}
        >
          <Icon name="power" size={13} />
          {provider.enabled ? "Disable" : "Enable"}
        </button>
        <Dialog
          trigger={<><Icon name="pencil" size={13} />Edit</>}
          triggerClassName="btn btn-ghost btn-sm"
          title={`Edit ${provider.name}`}
          description="Changing the base URL or key takes effect on the next request."
          size="lg"
        >
          <ProviderForm provider={provider} />
        </Dialog>
        <Dialog
          trigger={<Icon name="trash" size={13} />}
          triggerAriaLabel={`Remove ${provider.name}`}
          triggerClassName="btn btn-ghost btn-sm"
          title="Remove provider"
        >
          <DeleteProvider provider={provider} />
        </Dialog>
      </div>

      {result && (
        <div
          role="status"
          className="rounded-sm border px-2.5 py-2 text-[11.5px] leading-relaxed"
          style={{
            borderColor: result.ok ? "#bfe4d7" : "#f2c8c3",
            background: result.ok ? "var(--success-50)" : "var(--danger-50)",
            color: result.ok ? "var(--success-700)" : "var(--danger-700)",
          }}
        >
          <span className="flex items-center gap-1.5 font-medium">
            <Icon name={result.ok ? "circle-check" : "circle-x"} size={12} />
            {result.ok ? "Connection ok" : "Connection failed"} · {result.latencyMs} ms
          </span>
          <p className="mt-0.5 break-words">{result.message}</p>
          {result.models.length > 0 && (
            <p className="mt-1 font-mono text-[10.5px] opacity-80">
              {result.models.slice(0, 6).join(", ")}
              {result.models.length > 6 ? ` +${result.models.length - 6}` : ""}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function ProviderManager({ providers }: { providers: ProviderView[] }) {
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-[12.5px] text-ink-500">
          {providers.length === 0 ? "No provider configured." : `${plural(providers.length, "provider account")}.`}
        </p>
        <Dialog
          trigger={<><Icon name="plus" size={14} />Add provider</>}
          triggerClassName="btn btn-primary btn-sm"
          title="Add provider"
          description="One account per row. Keys are encrypted before they touch disk."
          size="lg"
        >
          <ProviderForm />
        </Dialog>
      </div>

      {providers.length === 0 ? (
        <div className="card grid place-items-center border-dashed px-4 py-14 text-center">
          <span className="grid h-10 w-10 place-items-center rounded-md" style={{ background: "var(--brand-50)", color: "var(--brand-700)" }}>
            <Icon name="server" size={18} />
          </span>
          <h2 className="mt-3 text-[14px] font-semibold text-ink-900">No providers yet</h2>
          <p className="mt-1 max-w-[46ch] text-[12px] leading-relaxed text-ink-500">
            Add an OpenAI, Anthropic, Gemini, or OpenAI-compatible endpoint. A connection test
            lists the models the key can see, which you can paste into the model field.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {providers.map((p) => (
            <li key={p.id} className="card p-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[15px] font-semibold text-ink-900">{p.name}</span>
                    <span className="badge badge-neutral font-mono text-[10.5px]">{p.type}</span>
                    {p.enabled ? (
                      p.coolingDown ? (
                        <span className="badge badge-warning">
                          <span className="status-dot" style={{ background: "var(--warning-500)" }} />
                          cooling until {new Date(p.cooldownUntil).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      ) : (
                        <span className="badge badge-success">
                          <span className="status-dot" style={{ background: "var(--success-500)" }} />
                          active
                        </span>
                      )
                    ) : (
                      <span className="badge badge-neutral">
                        <span className="status-dot" style={{ background: "var(--ink-300)" }} />
                        disabled
                      </span>
                    )}
                    {p.lastTestOk === true && <span className="badge badge-info">last test ok</span>}
                    {p.lastTestOk === false && <span className="badge badge-danger">last test failed</span>}
                  </div>

                  <p className="mt-1 break-all font-mono text-[11.5px] text-ink-500">{p.baseUrl}</p>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-ink-500">
                    <span className="flex items-center gap-1">
                      <Icon name="key-round" size={12} />
                      <span className="font-mono">{p.keyMasked}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <Icon name="box" size={12} />
                      {plural(p.modelIds.length, "model")}
                    </span>
                    {Object.keys(p.headers).length > 0 && (
                      <span className="flex items-center gap-1">
                        <Icon name="layers" size={12} />
                        {plural(Object.keys(p.headers).length, "header")}
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1">
                    {p.modelIds.slice(0, 8).map((m) => (
                      <code key={m} className="rounded-xs border border-line-subtle bg-surface-inset px-1.5 py-0.5 font-mono text-[10.5px] text-ink-600">
                        {m}
                      </code>
                    ))}
                    {p.modelIds.length > 8 && (
                      <span className="px-1 py-0.5 text-[10.5px] text-ink-400">+{p.modelIds.length - 8} more</span>
                    )}
                  </div>
                </div>

                <div className="shrink-0 md:max-w-[420px]">
                  <ProviderActions provider={p} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
