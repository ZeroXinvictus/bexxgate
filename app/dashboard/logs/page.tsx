import type { Metadata } from "next";
import Link from "next/link";
import { loadState } from "@/lib/store/store";
import { filterLogs } from "@/lib/stats";
import { plural } from "@/lib/plural";
import { Icon } from "@/components/Icon";

export const metadata: Metadata = { title: "Logs" };
export const dynamic = "force-dynamic";

function fullTime(ts: number): string {
  return new Date(ts).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function statusBadge(status: number) {
  if (status < 300) return "badge-success";
  if (status < 500) return "badge-warning";
  return "badge-danger";
}

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Record<string, string | undefined>;
}) {
  const state = await loadState();
  const limit = Math.min(Number(searchParams.limit || 25), 100);
  const offset = Math.max(0, Number(searchParams.offset || 0));

  const result = filterLogs(state.logs, {
    limit,
    offset,
    model: searchParams.model || undefined,
    providerId: searchParams.provider || undefined,
    status: searchParams.status || undefined,
    q: searchParams.q || undefined,
  });

  const models = Array.from(
    new Set(state.logs.flatMap((l) => [l.model, l.virtualModel].filter(Boolean) as string[]))
  ).slice(0, 40);

  function pageHref(nextOffset: number) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
      if (value && key !== "offset") params.set(key, value);
    }
    params.set("offset", String(nextOffset));
    return `/dashboard/logs?${params.toString()}`;
  }

  const hasFilters = Boolean(searchParams.q || searchParams.model || searchParams.provider || searchParams.status);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Logs</h1>
          <p className="mt-0.5 max-w-[70ch] text-[12.5px] leading-relaxed text-ink-500">
            {"Every attempt that reached a provider, plus the ones rejected before routing. Retention: "}
            {state.settings.logRetentionHours} hours.
          </p>
        </div>
        <p className="font-mono text-[11.5px] text-ink-500">
          {plural(result.total, "row")} match
        </p>
      </header>

      <form method="get" action="/dashboard/logs" className="card flex flex-col gap-3 p-3 md:flex-row md:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor="log-q" className="field-label">Search</label>
          <div className="relative">
            <Icon name="search" size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              id="log-q"
              name="q"
              defaultValue={searchParams.q || ""}
              className="input pl-8"
              placeholder="model, provider, error, request id"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 md:w-[360px]">
          <div>
            <label htmlFor="log-model" className="field-label">Model</label>
            <select id="log-model" name="model" defaultValue={searchParams.model || ""} className="select">
              <option value="">Any</option>
              {models.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="log-provider" className="field-label">Provider</label>
            <select id="log-provider" name="provider" defaultValue={searchParams.provider || ""} className="select">
              <option value="">Any</option>
              {state.providers.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="log-status" className="field-label">Outcome</label>
            <select id="log-status" name="status" defaultValue={searchParams.status || ""} className="select">
              <option value="">Any</option>
              <option value="ok">Success</option>
              <option value="error">Error</option>
              <option value="stream">Streaming</option>
            </select>
          </div>
          <div>
            <label htmlFor="log-limit" className="field-label">Rows</label>
            <select id="log-limit" name="limit" defaultValue={String(limit)} className="select">
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="submit" className="btn btn-primary btn-sm">
            <Icon name="list-filter" size={13} />
            Apply
          </button>
          {hasFilters && (
            <Link href="/dashboard/logs" className="btn btn-ghost btn-sm">
              Clear
            </Link>
          )}
        </div>
      </form>

      {result.data.length === 0 ? (
        <div className="card grid place-items-center border-dashed px-4 py-16 text-center">
          <Icon name="scroll-text" size={22} className="text-ink-300" />
          <h2 className="mt-2 text-[14px] font-semibold text-ink-900">
            {hasFilters ? "No row matches these filters" : "No requests yet"}
          </h2>
          <p className="mt-1 max-w-[46ch] text-[12px] leading-relaxed text-ink-500">
            {hasFilters
              ? "Widen the time window or clear a filter. Retention is set on the settings page."
              : "The first client call writes the first row. Send one from the playground to see the shape."}
          </p>
          <Link href={hasFilters ? "/dashboard/logs" : "/dashboard/playground"} className="btn btn-secondary btn-sm mt-3">
            {hasFilters ? "Clear filters" : "Open playground"}
          </Link>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="data-table">
              <caption className="sr-only">Gateway request log</caption>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Model</th>
                  <th scope="col">Provider</th>
                  <th scope="col">Status</th>
                  <th scope="col">Latency</th>
                  <th scope="col">Tokens</th>
                  <th scope="col">Cost</th>
                  <th scope="col"><span className="sr-only">Detail</span></th>
                </tr>
              </thead>
              <tbody>
                {result.data.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap font-mono text-[11px] text-ink-500">{fullTime(log.ts)}</td>
                    <td className="max-w-[190px]">
                      <span className="block truncate font-mono text-[11.5px] text-ink-800">{log.virtualModel || log.model}</span>
                      {log.virtualModel && log.virtualModel !== log.model && (
                        <span className="block truncate font-mono text-[10.5px] text-ink-400">{log.model}</span>
                      )}
 {log.demo && <span className="badge badge-warning mt-1">sample</span>}
                    </td>
                    <td className="whitespace-nowrap text-[12px]">
                      {log.providerName}
                      {log.fallbacks > 0 && (
                        <span className="ml-1.5 badge badge-warning">{log.fallbacks} skip</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${statusBadge(log.status)}`}>{log.status}</span>
                      {log.stream && <span className="ml-1 badge badge-neutral">sse</span>}
                    </td>
                    <td className="mono-num whitespace-nowrap text-[11.5px]">{log.latencyMs} ms</td>
                    <td className="mono-num whitespace-nowrap text-[11.5px]">
                      {log.promptTokens + log.completionTokens}
                    </td>
                    <td className="mono-num whitespace-nowrap text-[11.5px]">
                      ${log.costUsd < 0.01 ? log.costUsd.toFixed(4) : log.costUsd.toFixed(2)}
                    </td>
                    <td className="text-right">
                      <Link href={`/dashboard/logs/${log.id}`} className="btn btn-ghost btn-sm" aria-label={`Open request ${log.id}`}>
                        <Icon name="chevron-right" size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-[color:var(--line-subtle)] md:hidden">
            {result.data.map((log) => (
              <li key={log.id}>
                <Link href={`/dashboard/logs/${log.id}`} className="flex min-h-[64px] items-start gap-3 px-4 py-3 transition-colors duration-fast ease-out hover:bg-brand-50">
                  <span
                    className="status-dot mt-1.5"
                    style={{ background: log.status < 300 ? "var(--success-500)" : log.status < 500 ? "var(--warning-500)" : "var(--danger-500)" }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5"><span className="truncate font-mono text-[12px] text-ink-900">{log.virtualModel || log.model}</span>{log.demo && <span className="badge badge-warning shrink-0">sample</span>}</span>
                      <span className="mono-num shrink-0 text-[10.5px] text-ink-400">{log.status}</span>
                    </span>
                    <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-ink-500">
                      <span>{log.providerName}</span>
                      <span>{log.latencyMs} ms</span>
                      <span>{fullTime(log.ts)}</span>
                    </span>
                  </span>
                  <Icon name="chevron-right" size={14} className="mt-1 text-ink-300" />
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle px-4 py-3">
            <p className="text-[11.5px] text-ink-500">
              Showing {offset + 1}-{Math.min(offset + result.data.length, result.total)} of {result.total}
            </p>
            <div className="flex items-center gap-1.5">
              {offset > 0 ? (
                <Link href={pageHref(Math.max(0, offset - limit))} className="btn btn-secondary btn-sm">
                  <Icon name="chevron-down" size={13} className="rotate-90" />
                  Previous
                </Link>
              ) : (
                <button type="button" className="btn btn-secondary btn-sm" disabled>
                  <Icon name="chevron-down" size={13} className="rotate-90" />
                  Previous
                </button>
              )}
              {offset + limit < result.total ? (
                <Link href={pageHref(offset + limit)} className="btn btn-secondary btn-sm">
                  Next
                  <Icon name="chevron-down" size={13} className="-rotate-90" />
                </Link>
              ) : (
                <button type="button" className="btn btn-secondary btn-sm" disabled>
                  Next
                  <Icon name="chevron-down" size={13} className="-rotate-90" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
