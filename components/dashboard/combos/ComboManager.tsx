"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Dialog, useDialog } from "@/components/ui/Dialog";
import { plural } from "@/lib/plural";

export interface ComboLane {
  providerId: string;
  providerName: string;
  providerEnabled: boolean;
  providerType: string;
  modelIds: string[];
  weight: number;
}

export interface ComboView {
  virtualModel: string;
  strategy: "priority" | "round-robin" | "least-used";
  enabled: boolean;
  providers: ComboLane[];
}

export interface ProviderOption {
  id: string;
  name: string;
  type: string;
  modelIds: string[];
  enabled: boolean;
}

const strategyCopy: Record<string, string> = {
  priority: "Lanes run top to bottom. Weight breaks ties.",
  "round-robin": "Lanes rotate per request, lowest counter first.",
  "least-used": "The lane used longest ago goes first.",
};

interface LaneDraft {
  providerId: string;
  modelIds: string;
  weight: string;
}

function ComboForm({ combo, options }: { combo?: ComboView; options: ProviderOption[] }) {
  const router = useRouter();
  const { close } = useDialog();
  const [virtualModel, setVirtualModel] = useState(combo?.virtualModel || "");
  const [strategy, setStrategy] = useState<ComboView["strategy"]>(combo?.strategy || "priority");
  const [enabled, setEnabled] = useState(combo?.enabled ?? true);
  const [lanes, setLanes] = useState<LaneDraft[]>(
    combo && combo.providers.length > 0
      ? combo.providers.map((p) => ({ providerId: p.providerId, modelIds: p.modelIds.join(", "), weight: String(p.weight) }))
      : [{ providerId: options[0]?.id || "", modelIds: options[0]?.modelIds[0] || "", weight: "0" }]
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateLane(index: number, patch: Partial<LaneDraft>) {
    setLanes((prev) => prev.map((lane, i) => (i === index ? { ...lane, ...patch } : lane)));
  }

  function move(index: number, direction: -1 | 1) {
    setLanes((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!/^[A-Za-z0-9._:\/-]{1,120}$/.test(virtualModel.trim())) {
      setError("Virtual model must be 1-120 characters: letters, digits, dot, colon, slash, dash, underscore.");
      return;
    }
    const providers = lanes
      .filter((lane) => lane.providerId)
      .map((lane) => ({
        providerId: lane.providerId,
        modelIds: lane.modelIds
          .split(/[\n,]/)
          .map((m) => m.trim())
          .filter(Boolean),
        weight: Number(lane.weight) || 0,
      }));
    if (providers.length === 0) {
      setError("Add at least one provider lane.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(combo ? `/api/admin/combos/${encodeURIComponent(combo.virtualModel)}` : "/api/admin/combos", {
        method: combo ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          combo
            ? { providers, strategy, enabled }
            : { virtualModel: virtualModel.trim(), providers, strategy, enabled }
        ),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || "The server rejected the combo.");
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
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
        <div>
          <label htmlFor="combo-name" className="field-label">
            Virtual model name
          </label>
          <input
            id="combo-name"
            className="input font-mono text-[12.5px]"
            value={virtualModel}
            onChange={(e) => setVirtualModel(e.target.value)}
            placeholder="bexx/fast"
            disabled={busy || Boolean(combo)}
          />
          <p className="field-hint">This is the value clients put in &quot;model&quot;.</p>
        </div>
        <div>
          <label htmlFor="combo-strategy" className="field-label">
            Strategy
          </label>
          <select id="combo-strategy" className="select" value={strategy} onChange={(e) => setStrategy(e.target.value as ComboView["strategy"])} disabled={busy}>
            <option value="priority">priority</option>
            <option value="round-robin">round-robin</option>
            <option value="least-used">least-used</option>
          </select>
        </div>
      </div>

      <p className="flex items-start gap-1.5 rounded-sm border border-line-subtle bg-surface-inset px-2.5 py-2 text-[11.5px] text-ink-600">
        <Icon name="info" size={12} className="mt-0.5 shrink-0" />
        {strategyCopy[strategy]}
      </p>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="field-label mb-0">Lanes, in order</span>
          <span className="text-[11px] text-ink-400">lane 1 is tried first</span>
        </div>
        <ol className="space-y-2">
          {lanes.map((lane, index) => {
            const option = options.find((o) => o.id === lane.providerId);
            return (
              <li key={index} className="rounded-md border border-line-subtle bg-surface-card p-2.5">
                <div className="flex items-start gap-2">
                  <span className="mono-num mt-2 w-5 shrink-0 text-center text-[11px] text-ink-400">{index + 1}</span>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_96px]">
                      <select
                        aria-label={`Provider for lane ${index + 1}`}
                        className="select text-[12.5px]"
                        value={lane.providerId}
                        disabled={busy}
                        onChange={(e) => {
                          const next = options.find((o) => o.id === e.target.value);
                          updateLane(index, { providerId: e.target.value, modelIds: next?.modelIds[0] || "" });
                        }}
                      >
                        <option value="">Select provider</option>
                        {options.map((o) => (
                          <option key={o.id} value={o.id} disabled={!o.enabled}>
                            {o.name} ({o.type}){o.enabled ? "" : " - disabled"}
                          </option>
                        ))}
                      </select>
                      <input
                        aria-label={`Weight for lane ${index + 1}`}
                        className="input text-[12.5px]"
                        type="number"
                        min={0}
                        step={1}
                        value={lane.weight}
                        onChange={(e) => updateLane(index, { weight: e.target.value })}
                        disabled={busy}
                        placeholder="weight"
                      />
                    </div>
                    <input
                      aria-label={`Models for lane ${index + 1}`}
                      className="input font-mono text-[12px]"
                      value={lane.modelIds}
                      onChange={(e) => updateLane(index, { modelIds: e.target.value })}
                      disabled={busy}
                      placeholder={option?.modelIds.join(", ") || "model ids, comma separated"}
                    />
                  </div>
                  <div className="flex shrink-0 flex-col gap-1 pt-1">
                    <button type="button" onClick={() => move(index, -1)} className="btn btn-ghost btn-sm h-7 min-h-0 px-1.5" aria-label={`Move lane ${index + 1} up`} disabled={busy || index === 0}>
                      <Icon name="chevron-down" size={13} className="rotate-180" />
                    </button>
                    <button type="button" onClick={() => move(index, 1)} className="btn btn-ghost btn-sm h-7 min-h-0 px-1.5" aria-label={`Move lane ${index + 1} down`} disabled={busy || index === lanes.length - 1}>
                      <Icon name="chevron-down" size={13} />
                    </button>
                  </div>
                </div>
                {option && lane.modelIds.trim() === "" && (
                  <p className="ml-7 mt-1 text-[10.5px] text-ink-500">
                    Falls back to the provider default: {option.modelIds.slice(0, 3).join(", ")}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          className="btn btn-ghost btn-sm mt-2"
          onClick={() => setLanes((prev) => [...prev, { providerId: options.find((o) => !prev.some((p) => p.providerId === o.id))?.id || "", modelIds: "", weight: "0" }])}
          disabled={busy || lanes.length >= options.length}
        >
          <Icon name="plus" size={13} />
          Add lane
        </button>
        {lanes.length >= options.length && options.length > 0 && (
          <p className="mt-1 text-[11px] text-ink-400">Every configured provider already has a lane.</p>
        )}
      </div>

      <label className="flex min-h-[32px] items-center gap-2 text-[12.5px] text-ink-700">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={busy} className="h-4 w-4 rounded-xs accent-[var(--brand-600)]" />
        Enabled and listed in /v1/models
      </label>

      {error && (
        <p role="alert" className="rounded-sm border px-2.5 py-2 text-[12px]" style={{ borderColor: "#f2c8c3", background: "var(--danger-50)", color: "var(--danger-700)" }}>
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 border-t border-line-subtle pt-3">
        <button type="button" className="btn btn-secondary btn-sm" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || options.length === 0}>
          {busy ? <Icon name="loader-circle" size={14} className="animate-spin" /> : <Icon name="check" size={14} />}
          {combo ? "Save combo" : "Create combo"}
        </button>
      </div>
    </form>
  );
}

function DeleteCombo({ combo }: { combo: ComboView }) {
  const router = useRouter();
  const { close } = useDialog();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/combos/${encodeURIComponent(combo.virtualModel)}`, { method: "DELETE" });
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
        Clients sending <code className="rounded-xs bg-surface-inset px-1 font-mono text-[12px]">{combo.virtualModel}</code> will receive a 404 model error. Keys stay valid.
      </p>
      {error && <p role="alert" className="text-[12px]" style={{ color: "var(--danger-700)" }}>{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={close} disabled={busy}>Keep combo</button>
        <button type="button" className="btn btn-danger btn-sm" onClick={remove} disabled={busy}>
          <Icon name="trash" size={14} />
          {busy ? "Removing" : "Remove combo"}
        </button>
      </div>
    </div>
  );
}

function ComboRow({ combo, options }: { combo: ComboView; options: ProviderOption[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    try {
      await fetch(`/api/admin/combos/${encodeURIComponent(combo.virtualModel)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: !combo.enabled }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="card p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-sm border border-line-subtle bg-surface-inset px-1.5 py-0.5 font-mono text-[12.5px] text-ink-900">{combo.virtualModel}</code>
            <span className="badge badge-brand font-mono text-[10.5px]">{combo.strategy}</span>
            {combo.enabled ? (
              <span className="badge badge-success"><span className="status-dot" style={{ background: "var(--success-500)" }} />live</span>
            ) : (
              <span className="badge badge-neutral"><span className="status-dot" style={{ background: "var(--ink-300)" }} />disabled</span>
            )}
          </div>

          <ol className="mt-3 space-y-1.5">
            {combo.providers.map((lane, i) => (
              <li key={`${lane.providerId}-${i}`} className="flex flex-wrap items-center gap-2 text-[12px]">
                <span className="mono-num w-4 text-[10.5px] text-ink-400">{i + 1}</span>
                <Icon name={i === 0 ? "arrow-right" : "split"} size={12} className={i === 0 ? "text-brand-600" : "text-ink-300"} />
                <span className="font-medium text-ink-800">{lane.providerName}</span>
                {!lane.providerEnabled && <span className="badge badge-warning">provider disabled</span>}
                <span className="truncate font-mono text-[11px] text-ink-500">
                  {lane.modelIds.length > 0 ? lane.modelIds.join(", ") : "provider default models"}
                </span>
                {lane.weight !== 0 && <span className="badge badge-neutral font-mono text-[10px]">w{lane.weight}</span>}
              </li>
            ))}
          </ol>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button type="button" onClick={toggle} className="btn btn-ghost btn-sm" aria-pressed={combo.enabled} disabled={busy}>
            <Icon name="power" size={13} />
            {combo.enabled ? "Disable" : "Enable"}
          </button>
          <Dialog
            trigger={<><Icon name="pencil" size={13} />Edit</>}
            triggerClassName="btn btn-ghost btn-sm"
            title={`Edit ${combo.virtualModel}`}
            description="Reorder lanes to change which provider answers first."
            size="lg"
          >
            <ComboForm combo={combo} options={options} />
          </Dialog>
          <Dialog
            trigger={<Icon name="trash" size={13} />}
            triggerAriaLabel={`Remove combo ${combo.virtualModel}`}
            triggerClassName="btn btn-ghost btn-sm"
            title="Remove combo"
          >
            <DeleteCombo combo={combo} />
          </Dialog>
        </div>
      </div>
    </li>
  );
}

export function ComboManager({ combos, options }: { combos: ComboView[]; options: ProviderOption[] }) {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-ink-500">
          {combos.length === 0 ? "No virtual model yet." : `${plural(combos.length, "virtual model")} mapped to ${plural(options.length, "provider")}.`}
        </p>
        <Dialog
          trigger={<><Icon name="plus" size={14} />Create combo</>}
          triggerClassName="btn btn-primary btn-sm"
          title="Create combo"
          description="A combo is the name clients call. Lanes are the providers it may reach."
          size="lg"
        >
          <ComboForm options={options} />
        </Dialog>
      </div>

      {options.length === 0 ? (
        <div className="card grid place-items-center border-dashed px-4 py-14 text-center">
          <Icon name="server" size={22} className="text-ink-300" />
          <h2 className="mt-2 text-[14px] font-semibold text-ink-900">Add a provider first</h2>
          <p className="mt-1 max-w-[44ch] text-[12px] leading-relaxed text-ink-500">
            A combo without a provider has no lane to send traffic to. The provider page is one
            click away.
          </p>
        </div>
      ) : combos.length === 0 ? (
        <div className="card grid place-items-center border-dashed px-4 py-14 text-center">
          <Icon name="route" size={22} className="text-ink-300" />
          <h2 className="mt-2 text-[14px] font-semibold text-ink-900">No combo yet</h2>
          <p className="mt-1 max-w-[46ch] text-[12px] leading-relaxed text-ink-500">
            Create one name such as bexx/fast and put your providers in order. Clients then send
            that name as the model.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {combos.map((combo) => (
            <ComboRow key={combo.virtualModel} combo={combo} options={options} />
          ))}
        </ul>
      )}
    </>
  );
}
