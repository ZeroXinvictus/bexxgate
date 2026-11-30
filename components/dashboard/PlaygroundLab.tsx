"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { PlaygroundChat } from "@/components/dashboard/PlaygroundChat";
import { useLocale } from "@/components/i18n/LocaleProvider";

export interface TesterRunView {
  id: string;
  kind: string;
  createdAt: number;
  summary: Record<string, unknown>;
  rows: Array<Record<string, unknown>>;
}

interface Row {
  model: string;
  ok: boolean;
  status: number;
  latencyMs: number;
  text: string;
  promptTokens: number;
  completionTokens: number;
  provider: string;
  providerId: string;
  error?: string;
}

async function post(path: string, body: unknown) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) return { ok: false, data: null, error: json?.error?.message || `HTTP ${res.status}` };
  return { ok: true, data: json, error: undefined };
}

function ComparePanel({ models }: { models: string[] }) {
 const { t } = useLocale();
  const [selected, setSelected] = useState<string[]>(models.slice(0, 2));
  const [prompt, setPrompt] = useState("Summarise what this gateway does in two sentences.");
  const [system, setSystem] = useState("");
  const [temperature, setTemperature] = useState("0.7");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);

  function toggle(model: string) {
    setSelected((current) => {
      if (current.includes(model)) return current.filter((m) => m !== model);
      if (current.length >= 5) return current;
      return [...current, model];
    });
  }

  async function run(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (selected.length < 2) {
      setError(t("playground.compare.pick_two_models"));
      return;
    }
    setBusy(true);
    setError(null);
    setRows([]);
    const res = await post("/api/admin/playground/compare", {
      models: selected,
      prompt,
      systemPrompt: system || undefined,
      temperature: Number(temperature),
    });
    setBusy(false);
    if (!res.ok) return setError(res.error || t("playground.compare.compare_failed"));
    setRows(res.data?.data || []);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={run} className="card space-y-4 p-4">
        <div>
          <span className="field-label">Models <span className="text-ink-400">({selected.length}/5)</span></span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {models.map((model) => {
              const active = selected.includes(model);
              return (
                <button
                  key={model}
                  type="button"
                  onClick={() => toggle(model)}
                  aria-pressed={active}
                  className={
                    "min-h-[36px] rounded-sm border px-2.5 py-1.5 font-mono text-[11.5px] transition-colors " +
                    (active
                      ? "border-brand-600 bg-brand-50 text-brand-700"
                      : "border-line-subtle bg-surface-card text-ink-600 hover:text-ink-900")
                  }
                >
                  {model}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
          <div>
            <label className="field-label" htmlFor="cmp-system">System prompt, optional</label>
            <input id="cmp-system" className="input mt-1" value={system} onChange={(e) => setSystem(e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="cmp-temp">Temperature</label>
            <input id="cmp-temp" className="input mt-1" value={temperature} onChange={(e) => setTemperature(e.target.value)} inputMode="decimal" />
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="cmp-prompt">Prompt</label>
          <textarea id="cmp-prompt" className="textarea mt-1" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} required />
        </div>
        {error && <p role="alert" className="text-[12px] text-danger-600">{error}</p>}
        <div className="flex justify-end">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            <Icon name="play" size={13} /> {busy ? t("playground.compare.running") : t("playground.compare.run_comparison")}
          </button>
        </div>
      </form>

      {rows.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => (
            <section key={row.model} className="card flex flex-col p-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="min-w-0 truncate font-mono text-[11.5px] font-medium text-ink-900">{row.model}</h2>
                <span className={"badge " + (row.ok ? "badge-success" : "badge-danger")}>{row.ok ? "ok" : `HTTP ${row.status}`}</span>
              </div>
              <p className="mt-1 text-[10.5px] text-ink-500">
                {row.provider || "no provider"} · {row.latencyMs} ms · {row.promptTokens}+{row.completionTokens} tok
              </p>
              <pre className="mt-2 max-h-64 flex-1 overflow-auto whitespace-pre-wrap rounded-md border border-line-subtle bg-surface-inset p-2 text-[11.5px] leading-relaxed text-ink-700">
                {row.ok ? row.text || t("playground.compare.empty_result") : row.error || t("playground.compare.failed_result")}
              </pre>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function TesterPanel({ models, history }: { models: string[]; history: TesterRunView[] }) {
 const { t } = useLocale();
  const [kind, setKind] = useState("capabilities");
  const [selected, setSelected] = useState<string[]>(models.slice(0, 3));
  const [single, setSingle] = useState(models[0] || "");
  const [iterations, setIterations] = useState("5");
  const [concurrency, setConcurrency] = useState("2");
  const [prompt, setPrompt] = useState("Reply with the single word OK.");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState<TesterRunView[]>(history);

  function toggle(model: string) {
    setSelected((current) => {
      if (current.includes(model)) return current.filter((m) => m !== model);
      if (current.length >= 10) return current;
      return [...current, model];
    });
  }

  async function run(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const payload: Record<string, unknown> = { kind, prompt };
    if (kind === "load") {
      payload.model = single;
      payload.iterations = Number(iterations);
      payload.concurrency = Number(concurrency);
    } else {
      payload.models = selected;
    }
    const res = await post("/api/admin/tester", payload);
    setBusy(false);
    if (!res.ok) return setError(res.error || "The tester failed.");
    const run = res.data?.data;
    if (run) setRuns((current) => [run, ...current].slice(0, 20));
  }

  return (
    <div className="space-y-4">
      <form onSubmit={run} className="card space-y-4 p-4">
        <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
          <div>
            <label className="field-label" htmlFor="tester-kind">Test kind</label>
            <select id="tester-kind" className="select mt-1" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="capabilities">Capabilities check</option>
              <option value="batch">Batch prompt</option>
              <option value="connection">Connection check</option>
              <option value="load">Load sample</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="tester-prompt">Prompt</label>
            <input id="tester-prompt" className="input mt-1" value={prompt} onChange={(e) => setPrompt(e.target.value)} required />
          </div>
        </div>

        {kind === "load" ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="field-label" htmlFor="tester-model">Model</label>
              <select id="tester-model" className="select mt-1" value={single} onChange={(e) => setSingle(e.target.value)}>
                {models.map((model) => <option key={model} value={model}>{model}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="tester-iter">Iterations, max 50</label>
              <input id="tester-iter" className="input mt-1" value={iterations} onChange={(e) => setIterations(e.target.value)} inputMode="numeric" />
            </div>
            <div>
              <label className="field-label" htmlFor="tester-conc">Concurrency, max 10</label>
              <input id="tester-conc" className="input mt-1" value={concurrency} onChange={(e) => setConcurrency(e.target.value)} inputMode="numeric" />
            </div>
          </div>
        ) : (
          <div>
            <span className="field-label">Models <span className="text-ink-400">({selected.length}/10)</span></span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {models.map((model) => {
                const active = selected.includes(model);
                return (
                  <button
                    key={model}
                    type="button"
                    onClick={() => toggle(model)}
                    aria-pressed={active}
                    className={
                      "min-h-[36px] rounded-sm border px-2.5 py-1.5 font-mono text-[11.5px] transition-colors " +
                      (active
                        ? "border-brand-600 bg-brand-50 text-brand-700"
                        : "border-line-subtle bg-surface-card text-ink-600 hover:text-ink-900")
                    }
                  >
                    {model}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && <p role="alert" className="text-[12px] text-danger-600">{error}</p>}
        <div className="flex justify-end">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            <Icon name="activity" size={13} /> {busy ? t("playground.compare.running") : t("playground.tester.run_test")}
          </button>
        </div>
      </form>

      {runs.length === 0 ? (
        <div className="card grid place-items-center border-dashed px-4 py-12 text-center">
          <Icon name="activity" size={22} className="text-ink-300" />
          <p className="mt-2 text-[13px] font-medium text-ink-800">No test run yet</p>
          <p className="mt-1 text-[12px] text-ink-500">Run a check to record latency, tokens, and failures.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {runs.map((run) => (
            <section key={run.id} className="card overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-line-subtle px-4 py-2.5">
                <span className="badge badge-brand">{run.kind}</span>
                <span className="text-[11px] text-ink-500">{new Date(run.createdAt).toISOString().slice(0, 16).replace("T", " ")}</span>
                <span className="ml-auto flex flex-wrap gap-3 text-[11px] text-ink-600">
                  <span>ok {String(run.summary.ok ?? 0)}/{String(run.summary.total ?? 0)}</span>
                  <span>avg {String(run.summary.avgLatencyMs ?? 0)} ms</span>
                  <span>p95 {String(run.summary.p95LatencyMs ?? 0)} ms</span>
                  <span>{String(run.summary.promptTokens ?? 0)}+{String(run.summary.completionTokens ?? 0)} tok</span>
                </span>
              </div>
              <div className="overflow-x-auto" role="region" aria-label="Model comparison results" tabIndex={0}>
                <table className="data-table w-full min-w-[520px]">
                  <thead>
                    <tr><th>Model</th><th>Status</th><th>Latency</th><th>Tokens</th><th>Provider</th></tr>
                  </thead>
                  <tbody>
                    {run.rows.map((row, index) => {
                      const r = row as unknown as Row;
                      return (
                        <tr key={`${run.id}-${index}`}>
                          <td className="font-mono text-[11px] text-ink-800">{r.model}</td>
                          <td>
                            <span className={"badge " + (r.ok ? "badge-success" : "badge-danger")}>{r.ok ? "ok" : `HTTP ${r.status}`}</span>
                          </td>
                          <td className="mono-num text-[11.5px]">{r.latencyMs} ms</td>
                          <td className="mono-num text-[11.5px]">{r.promptTokens}+{r.completionTokens}</td>
                          <td className="text-[11.5px] text-ink-600">{r.provider || "-"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

const TABS = [
  { id: "chat", key: "playground.tab_chat", icon: "message-square" },
  { id: "compare", key: "playground.tab_compare", icon: "layout-list" },
  { id: "tester", key: "playground.tab_tester", icon: "activity" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function PlaygroundTabs({ models, history }: { models: string[]; history: TesterRunView[] }) {
 const { t } = useLocale();
  const [tab, setTab] = useState<TabId>("chat");

  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-1 border-b border-line-subtle" role="tablist" aria-label="Playground modes">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            onClick={() => setTab(entry.id)}
            className={
              "flex min-h-[44px] items-center gap-2 rounded-sm px-3 py-2 text-[13px] transition-colors " +
              (tab === entry.id
                ? "border-b-2 border-brand-600 font-medium text-ink-900"
                : "border-b-2 border-transparent text-ink-500 hover:text-ink-800")
            }
          >
            <Icon name={entry.icon} size={15} />
            {t(entry.key as string)}
          </button>
        ))}
      </nav>

      {tab === "chat" && <PlaygroundChat models={models} />}
      {tab === "compare" && <ComparePanel models={models} />}
      {tab === "tester" && <TesterPanel models={models} history={history} />}
    </div>
  );
}
