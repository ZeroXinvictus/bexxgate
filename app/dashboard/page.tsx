import Link from "next/link";
import { loadState } from "@/lib/store/store";
import { computeStats } from "@/lib/stats";
import { plural } from "@/lib/plural";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { UsageChart } from "@/components/dashboard/UsageChart";
import { Icon } from "@/components/Icon";

export const dynamic = "force-dynamic";

const periods = [
  { hours: 6, label: "6h" },
  { hours: 24, label: "24h" },
  { hours: 72, label: "3d" },
  { hours: 168, label: "7d" },
];

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return `${Math.max(1, Math.round(diff / 1000))}s ago`;
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return `${Math.round(diff / 86_400_000)}d ago`;
}

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: { hours?: string };
}) {
  const state = await loadState();
  const hoursParam = Number(searchParams.hours || 24);
  const hours = periods.some((p) => p.hours === hoursParam) ? hoursParam : 24;
  const stats = computeStats(state, hours);

  const cooling = state.providers.filter((p) => p.cooldownUntil > Date.now());
  const enabledProviders = state.providers.filter((p) => p.enabled);
  const enabledCombos = state.modelMap.filter((m) => m.enabled);
  const activeKeys = state.apiKeys.filter((k) => !k.revoked);
  const recent = [...state.logs].sort((a, b) => b.ts - a.ts).slice(0, 7);
  const demoRows = state.logs.filter((l) => l.demo && l.ts >= Date.now() - hours * 3600_000).length;

  const maxProviderRequests = Math.max(1, ...stats.providerBreakdown.map((p) => p.requests));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="mt-0.5 text-[12.5px] text-ink-500">
            Traffic for the last {hours === 168 ? "7 days" : hours === 72 ? "3 days" : `${hours} hours`}, read from the request log.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {demoRows > 0 && (
            <span
              className="badge badge-warning"
              title="Created by scripts/seed-demo.mjs for local preview. Run npm run clear:demo to remove these rows."
            >
              <Icon name="flask-conical" size={11} />
              {demoRows} sample rows
            </span>
          )}
          <div className="inline-flex items-center gap-0.5 rounded-md border border-line-subtle bg-surface-card p-0.5 shadow-e1" role="group" aria-label="Time range">
            {periods.map((p) => {
              const active = p.hours === hours;
              return (
                <Link
                  key={p.hours}
                  href={`/dashboard?hours=${p.hours}`}
                  aria-current={active ? "true" : undefined}
                  className={[
                    "flex min-h-[44px] min-w-[44px] items-center justify-center rounded-sm px-3 font-mono text-[11.5px] transition-colors duration-fast ease-out lg:min-h-[30px] lg:min-w-0 lg:px-2.5",
                    active ? "bg-brand-600 text-white" : "text-ink-500 hover:bg-surface-inset hover:text-ink-800",
                  ].join(" ")}
                >
                  {p.label}
                </Link>
              );
            })}
          </div>
          <Link href="/dashboard/providers" className="btn btn-secondary btn-sm">
            <Icon name="plus" size={14} />
            Add provider
          </Link>
        </div>
      </div>

      {(state.providers.length === 0 || enabledCombos.length === 0) && (
        <div className="card flex flex-col gap-4 border-dashed p-5 sm:flex-row sm:items-center sm:justify-between" role="status">
          <div className="flex gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md" style={{ background: "var(--brand-50)", color: "var(--brand-700)" }}>
              <Icon name="waypoints" size={17} />
            </span>
            <div>
              <p className="text-[13.5px] font-medium text-ink-900">
                {state.providers.length === 0 ? "No provider yet" : "No combo yet"}
              </p>
              <p className="mt-0.5 max-w-[62ch] text-[12px] leading-relaxed text-ink-500">
                {state.providers.length === 0
                  ? "A provider is one upstream account with its key and models. Add one first, then map a virtual model to it."
                  : "A combo is the name your clients send. Map one to the providers above so /v1/chat/completions has somewhere to go."}
              </p>
            </div>
          </div>
          <Link href={state.providers.length === 0 ? "/dashboard/providers" : "/dashboard/combos"} className="btn btn-primary btn-sm shrink-0">
            {state.providers.length === 0 ? "Add the first provider" : "Create a combo"}
            <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      )}

      <section aria-label="Fleet status" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "Providers", value: `${enabledProviders.length}/${state.providers.length}`, hint: cooling.length ? `${cooling.length} cooling down` : "no cooldowns", icon: "server", tone: cooling.length ? "warning" : "success" },
          { label: "Combos", value: `${enabledCombos.length}`, hint: `${state.modelMap.length - enabledCombos.length} disabled`, icon: "route", tone: "brand" },
          { label: "Active keys", value: `${activeKeys.length}`, hint: `${state.apiKeys.length - activeKeys.length} revoked`, icon: "key-round", tone: "neutral" },
          { label: "Retention", value: `${state.settings.logRetentionHours}h`, hint: `${state.logs.length} rows stored`, icon: "clock", tone: "neutral" },
        ].map((item) => (
          <div key={item.label} className="flex items-center gap-3 rounded-md border border-line-subtle bg-surface-card px-3 py-2.5 shadow-e1">
            <span className="grid h-7 w-7 place-items-center rounded-sm" style={{ background: "var(--surface-inset)", color: "var(--ink-600)" }}>
              <Icon name={item.icon} size={14} />
            </span>
            <div className="min-w-0">
              <p className="text-[10.5px] font-medium uppercase tracking-wide text-ink-500">{item.label}</p>
              <p className="flex flex-wrap items-baseline gap-x-1.5 text-[13px] font-medium text-ink-900">
                <span className="mono-num">{item.value}</span>
                <span className="text-[11px] font-normal text-ink-500">{item.hint}</span>
              </p>
            </div>
          </div>
        ))}
      </section>

      <section aria-label="Key numbers" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Requests"
          value={stats.totalRequests}
          icon="activity"
          tone="brand"
          emphasis
          hint={`${stats.streamRequests} streaming, ${stats.fallbackRequests} used fallback`}
          footer="counted from stored log rows"
        />
        <KpiCard
          label="Error rate"
          value={stats.errorRate}
          format="pct"
          icon="triangle-exclamation-point"
          tone={stats.errorRate > 5 ? "danger" : stats.errorRate > 0 ? "warning" : "success"}
          hint={`${stats.totalErrors} of ${stats.totalRequests} requests failed`}
        />
        <KpiCard
          label="p95 latency"
          value={stats.p95Latency}
          format="ms"
          icon="timer"
          tone="info"
          hint={`median ${stats.p50Latency} ms, mean ${stats.avgLatency} ms`}
        />
        <KpiCard
          label="Estimated cost"
          value={stats.totalCost}
          format="usd"
          icon="coins"
          tone="neutral"
          hint={`${stats.totalTokens.toLocaleString("en-US")} tokens`}
          footer="priced from the local model table"
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
        <section className="card p-4 md:p-5" aria-labelledby="usage-title">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="usage-title" className="text-[14px] font-semibold text-ink-900">
                Request volume
              </h2>
              <p className="text-[11.5px] text-ink-500">
                {stats.buckets.length} buckets of{" "}
                {hours <= 6 ? "15 minutes" : hours <= 48 ? "one hour" : "six hours"}
              </p>
            </div>
            <Link href="/dashboard/logs" className="btn btn-ghost btn-sm">
              Open logs
              <Icon name="arrow-right" size={13} />
            </Link>
          </div>
          {stats.totalRequests === 0 ? (
            <div className="grid place-items-center rounded-md border border-dashed border-line-strong px-4 py-12 text-center">
              <Icon name="chart-line" size={22} className="text-ink-300" />
              <p className="mt-2 text-[13px] font-medium text-ink-700">No requests in this window</p>
              <p className="mt-0.5 max-w-[36ch] text-[11.5px] text-ink-500">
                Send one from the playground or point a client at /v1/chat/completions.
              </p>
              <Link href="/dashboard/playground" className="btn btn-secondary btn-sm mt-3">
                Open playground
              </Link>
            </div>
          ) : (
            <UsageChart buckets={stats.buckets} hours={hours} />
          )}
        </section>

        <section className="card p-4 md:p-5" aria-labelledby="providers-title">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="providers-title" className="text-[14px] font-semibold text-ink-900">
              Lanes used
            </h2>
            <span className="font-mono text-[11px] text-ink-400">{stats.providerBreakdown.length} active</span>
          </div>
          {stats.providerBreakdown.length === 0 ? (
            <p className="rounded-md border border-dashed border-line-strong px-3 py-8 text-center text-[12px] text-ink-500">
              No provider has answered a request in this window.
            </p>
          ) : (
            <ul className="space-y-3">
              {stats.providerBreakdown.map((p) => (
                <li key={p.providerId}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[12.5px] text-ink-800">{p.providerName}</span>
                    <span className="mono-num shrink-0 text-[11.5px] text-ink-500">
                      {p.requests} req / {p.avgLatency} ms
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--surface-inset)" }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(3, (p.requests / maxProviderRequests) * 100)}%`,
                        background: p.errors > 0 ? "var(--warning-500)" : "var(--brand-500)",
                      }}
                    />
                  </div>
                  {p.errors > 0 && (
                    <p className="mt-1 text-[10.5px]" style={{ color: "var(--warning-700)" }}>
                      {plural(p.errors, "failed attempt")} on this lane
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 border-t border-line-subtle pt-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Status bands</h3>
            <ul className="mt-2 space-y-1.5">
              {stats.statusBands.map((band) => (
                <li key={band.band} className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-2">
                    <span
                      className="status-dot"
                      style={{
                        background:
                          band.band === "2xx"
                            ? "var(--success-500)"
                            : band.band === "4xx"
                              ? "var(--warning-500)"
                              : "var(--danger-500)",
                      }}
                    />
                    <span className="font-mono text-ink-600">{band.band}</span>
                  </span>
                  <span className="mono-num text-ink-700">{band.count}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <section className="card overflow-hidden" aria-labelledby="recent-title">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-4 py-3">
          <div>
            <h2 id="recent-title" className="text-[14px] font-semibold text-ink-900">
              Recent requests
            </h2>
            <p className="text-[11.5px] text-ink-500">Newest first, including failed attempts.</p>
          </div>
          <Link href="/dashboard/logs" className="btn btn-ghost btn-sm">
            All logs
            <Icon name="arrow-right" size={13} />
          </Link>
        </div>

        {recent.length === 0 ? (
          <p className="px-4 py-10 text-center text-[12px] text-ink-500">
            Nothing logged yet. Requests appear here as soon as a key is used.
          </p>
        ) : (
          <>
            <div className="hidden md:block">
              <table className="data-table">
                <caption className="sr-only">Recent gateway requests</caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Model</th>
                    <th scope="col">Lane</th>
                    <th scope="col">Status</th>
                    <th scope="col">Latency</th>
                    <th scope="col">Tokens</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((log) => (
                    <tr key={log.id}>
                      <td className="whitespace-nowrap font-mono text-[11.5px] text-ink-500">{timeAgo(log.ts)}</td>
                      <td className="max-w-[220px] truncate font-mono text-[11.5px] text-ink-800">
                        {log.virtualModel || log.model}
                      </td>
                      <td className="text-[12px]">{log.providerName}</td>
                      <td>
                        <span className={`badge ${log.status < 400 ? "badge-success" : "badge-danger"}`}>{log.status}</span>
                      </td>
                      <td className="mono-num text-[11.5px]">{log.latencyMs} ms</td>
                      <td className="mono-num text-[11.5px]">{log.promptTokens + log.completionTokens}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-[color:var(--line-subtle)] md:hidden">
              {recent.map((log) => (
                <li key={log.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 truncate font-mono text-[12px] text-ink-800">{log.virtualModel || log.model}</p>
                    <span className={`badge ${log.status < 400 ? "badge-success" : "badge-danger"}`}>{log.status}</span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-ink-500">
                    {log.providerName} / {log.latencyMs} ms / {timeAgo(log.ts)}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
