import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadState } from "@/lib/store/store";
import { Icon } from "@/components/Icon";
import { plural } from "@/lib/plural";

export const metadata: Metadata = { title: "Request detail" };
export const dynamic = "force-dynamic";

export default async function LogDetailPage({ params }: { params: { id: string } }) {
  const state = await loadState();
  const log = state.logs.find((l) => l.id === params.id);
  if (!log) notFound();

  const key = state.apiKeys.find((k) => k.id === log.apiKeyId);
  const provider = state.providers.find((p) => p.id === log.providerId);

  const rows: Array<{ label: string; value: React.ReactNode; mono?: boolean }> = [
    { label: "Request id", value: log.id, mono: true },
    { label: "Timestamp", value: new Date(log.ts).toLocaleString("en-GB", { dateStyle: "full", timeStyle: "medium" }) },
    { label: "Virtual model", value: log.virtualModel || log.model, mono: true },
    { label: "Upstream model", value: log.model, mono: true },
    { label: "Provider", value: `${log.providerName}${provider ? ` (${provider.type})` : ""}` },
    { label: "Status", value: <span className={`badge ${log.status < 300 ? "badge-success" : log.status < 500 ? "badge-warning" : "badge-danger"}`}>{log.status}</span> },
    { label: "Latency", value: `${log.latencyMs} ms`, mono: true },
    { label: "Streaming", value: log.stream ? "yes, server-sent events" : "no, single JSON body" },
    { label: "Lanes skipped", value: String(log.fallbacks) },
    { label: "Prompt tokens", value: log.promptTokens.toLocaleString("en-US"), mono: true },
    { label: "Completion tokens", value: log.completionTokens.toLocaleString("en-US"), mono: true },
    { label: "Estimated cost", value: `$${log.costUsd.toFixed(6)}`, mono: true },
    { label: "Client key", value: key ? key.name : "admin playground or unknown" },
    { label: "Client address", value: log.clientIp, mono: true },
  ];

  return (
    <div className="space-y-5">
      <div>
        <Link href="/dashboard/logs" className="inline-flex items-center gap-1.5 text-[12px] text-ink-500 hover:text-ink-800">
          <Icon name="chevron-down" size={13} className="rotate-90" />
          Back to logs
        </Link>
        <h1 className="mt-2 page-title">Request detail</h1>
        <p className="mt-0.5 font-mono text-[11.5px] text-ink-500">{log.id}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section className="card overflow-hidden" aria-labelledby="detail-fields">
          <h2 id="detail-fields" className="border-b border-line-subtle px-4 py-3 text-[13px] font-semibold text-ink-900">
            Recorded fields
          </h2>
          <dl className="divide-y divide-[color:var(--line-subtle)]">
            {rows.map((row) => (
              <div key={row.label} className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 px-4 py-2.5 sm:grid-cols-[170px_minmax(0,1fr)]">
                <dt className="text-[11.5px] text-ink-500">{row.label}</dt>
                <dd className={`min-w-0 break-words text-[12px] text-ink-800 ${row.mono ? "font-mono" : ""}`}>{row.value}</dd>
              </div>
            ))}
          </dl>
          {log.error && (
            <div className="border-t border-line-subtle px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--danger-700)" }}>
                Error
              </p>
              <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-sm border px-2.5 py-2 font-mono text-[11.5px]" style={{ borderColor: "#f2c8c3", background: "var(--danger-50)", color: "var(--danger-700)" }}>
                {log.error}
              </pre>
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <section className="card p-4" aria-labelledby="detail-path">
            <h2 id="detail-path" className="text-[13px] font-semibold text-ink-900">Path taken</h2>
            <ol className="mt-3 space-y-2 text-[12px]">
              <li className="flex items-center gap-2 text-ink-600">
                <Icon name="send" size={13} className="text-ink-400" />
                Client request accepted
              </li>
              <li className="flex items-center gap-2 text-ink-600">
                <Icon name="shield-check" size={13} className="text-ink-400" />
                Key limits and allowlist passed
              </li>
              <li className="flex items-center gap-2 text-ink-600">
                <Icon name="route" size={13} className="text-ink-400" />
                {log.virtualModel ? `Combo ${log.virtualModel} resolved` : "Direct model passthrough"}
              </li>
              <li className="flex items-center gap-2 text-ink-800">
                <Icon name="zap" size={13} className="text-brand-600" />
                Lane answered: {log.providerName}
              </li>
            </ol>
            {log.fallbacks > 0 && (
              <p className="mt-3 rounded-sm border px-2.5 py-2 text-[11.5px] leading-relaxed" style={{ borderColor: "#f0d6ab", background: "var(--warning-50)", color: "var(--warning-700)" }}>
                {plural(log.fallbacks, "earlier lane")} {log.fallbacks === 1 ? "was" : "were"} skipped by a rate limit, a 5xx, or a timeout.
              </p>
            )}
          </section>

          <section className="card p-4" aria-labelledby="detail-cost">
            <h2 id="detail-cost" className="text-[13px] font-semibold text-ink-900">Cost source</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-500">
              Token counts come from the provider response. The price table is local, so the
              number is an estimate, not an invoice.
            </p>
            <p className="mt-2 font-mono text-[12px] text-ink-700">
              {log.promptTokens} prompt + {log.completionTokens} completion tokens
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
