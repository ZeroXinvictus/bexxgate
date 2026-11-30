"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Dialog, useDialog } from "@/components/ui/Dialog";
import { useLocale } from "@/components/i18n/LocaleProvider";

export interface PoolView {
 id: string;
 name: string;
 strategy: "round-robin" | "random" | "least-latency" | "sticky";
 enabled: boolean;
 usable: number;
 total: number;
}

export interface ProxyView {
 id: string;
 poolId: string;
 label: string;
 protocol: "http" | "https" | "socks5";
 host: string;
 port: string | number;
 enabled: boolean;
 hasAuth: boolean;
 lastExitIp: string | null;
 successRate: number | null;
 requests: number;
 cooldownUntil: number;
}

export interface ScopedTarget {
 id: string;
 name: string;
 proxyMode: "inherit" | "direct" | "pool";
 proxyPoolId: string | null;
}

interface Props {
 pools: PoolView[];
 proxies: ProxyView[];
 providers: ScopedTarget[];
 mediaProviders: ScopedTarget[];
 keys: ScopedTarget[];
}

async function send(path: string, method: string, body?: unknown) {
 const res = await fetch(path, {
 method,
 headers: body === undefined ? undefined : { "content-type": "application/json" },
 body: body === undefined ? undefined : JSON.stringify(body),
 });
 const json = await res.json().catch(() => null);
 if (!res.ok) return { ok: false, data: null, error: json?.error?.message || `HTTP ${res.status}` };
 return { ok: true, data: json };
}

function PoolForm({ pool }: { pool?: PoolView }) {
 const { t } = useLocale();
 const router = useRouter();
 const { close } = useDialog();
 const [name, setName] = useState(pool?.name || "");
 const [strategy, setStrategy] = useState(pool?.strategy || "round-robin");
 const [enabled, setEnabled] = useState(pool?.enabled ?? true);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState<string | null>(null);

 async function submit(event: React.FormEvent) {
 event.preventDefault();
 if (busy) return;
 setBusy(true);
 setError(null);
 const res = pool
 ? await send(`/api/admin/proxies/pools/${pool.id}`, "PATCH", { name, strategy, enabled })
 : await send("/api/admin/proxies/pools", "POST", { name, strategy, enabled });
 setBusy(false);
 if (!res.ok) {
 setError(res.error || t("proxies.save_failed"));
 return;
 }
 close();
 router.refresh();
 }

 return (
 <form onSubmit={submit} className="space-y-4" noValidate>
 <div>
 <label className="field-label" htmlFor="pool-name">{t("proxies.pool_name")}</label>
 <input id="pool-name" className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
 </div>
 <div>
 <label className="field-label" htmlFor="pool-strategy">{t("proxies.selection_strategy")}</label>
 <select id="pool-strategy" className="select mt-1" value={strategy} onChange={(e) => setStrategy(e.target.value as typeof strategy)}>
 <option value="round-robin">{t("proxies.strategy_round_robin")}</option>
 <option value="random">{t("proxies.strategy_random")}</option>
 <option value="least-latency">{t("proxies.strategy_least_latency")}</option>
 <option value="sticky">{t("proxies.strategy_sticky")}</option>
 </select>
 <p className="field-hint">
 {strategy === "round-robin" && t("proxies.pool_strategy_detail_round_robin")}
 {strategy === "random" && t("proxies.pool_strategy_detail_random")}
 {strategy === "least-latency" && t("proxies.pool_strategy_detail_least_latency")}
 {strategy === "sticky" && t("proxies.pool_strategy_detail_sticky")}
 </p>
 </div>
 <label className="flex items-center gap-2 text-[12.5px] text-ink-700">
 <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
 {t("proxies.enabled_label")}
 </label>
 {error && <p role="alert" className="text-[12px] text-danger-600">{error}</p>}
 <div className="flex justify-end gap-2">
 <button type="button" className="btn btn-secondary btn-sm" onClick={close}>{t("tools.cancel")}</button>
 <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving" : pool ? t("proxies.pool_edit_title") : t("proxies.new_pool")}</button>
 </div>
 </form>
 );
}

function ProxyForm({ pools, proxy }: { pools: PoolView[]; proxy?: ProxyView }) {
 const { t } = useLocale();
 const router = useRouter();
 const { close } = useDialog();
 const [poolId, setPoolId] = useState(proxy?.poolId || pools[0]?.id || "");
 const [label, setLabel] = useState(proxy?.label || "");
 const [protocol, setProtocol] = useState(proxy?.protocol || "http");
 const [host, setHost] = useState(proxy?.host || "");
 const [port, setPort] = useState(String(proxy?.port || "8080"));
 const [username, setUsername] = useState("");
 const [password, setPassword] = useState("");
 const [clearAuth, setClearAuth] = useState(false);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState<string | null>(null);

 async function submit(event: React.FormEvent) {
 event.preventDefault();
 if (busy) return;
 setBusy(true);
 setError(null);
 const payload: Record<string, unknown> = {
 poolId,
 label,
 protocol,
 host,
 port: Number(port),
 enabled: proxy?.enabled ?? true,
 };
 if (username.trim() && password) {
 payload.username = username.trim();
 payload.password = password;
 }
 if (clearAuth) payload.clearAuth = true;
 const res = proxy
 ? await send(`/api/admin/proxies/${proxy.id}`, "PATCH", payload)
 : await send("/api/admin/proxies", "POST", payload);
 setBusy(false);
 if (!res.ok) {
 setError(res.error || t("proxies.save_failed"));
 return;
 }
 close();
 router.refresh();
 }

 return (
 <form onSubmit={submit} className="space-y-4" noValidate>
 <div className="grid gap-3 sm:grid-cols-2">
 <div>
 <label className="field-label" htmlFor="proxy-pool">{t("proxies.col_pool")}</label>
 <select id="proxy-pool" className="select mt-1" value={poolId} onChange={(e) => setPoolId(e.target.value)} required>
 {pools.length === 0 && <option value="">{t("proxies.pool_select_first")}</option>}
 {pools.map((pool) => (
 <option key={pool.id} value={pool.id}>{pool.name}</option>
 ))}
 </select>
 </div>
 <div>
 <label className="field-label" htmlFor="proxy-label">{t("proxies.col_label")}</label>
 <input id="proxy-label" className="input mt-1" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="frankfurt-1" maxLength={80} />
 </div>
 <div className="grid gap-3 sm:grid-cols-[1fr_1fr_120px]">
 <div>
 <label className="field-label" htmlFor="proxy-protocol">Protocol</label>
 <select id="proxy-protocol" className="select mt-1" value={protocol} onChange={(e) => setProtocol(e.target.value as typeof protocol)}>
 <option value="http">HTTP</option>
 <option value="https">HTTPS</option>
 <option value="socks5">SOCKS5</option>
 </select>
 </div>
 <div>
 <label className="field-label" htmlFor="proxy-host">Host</label>
 <input id="proxy-host" className="input mt-1 font-mono" value={host} onChange={(e) => setHost(e.target.value)} placeholder="10.0.0.5" required />
 </div>
 <div>
 <label className="field-label" htmlFor="proxy-port">Port</label>
 <input id="proxy-port" className="input mt-1 font-mono" value={port} onChange={(e) => setPort(e.target.value)} inputMode="numeric" required />
 </div>
 <div className="grid gap-3 sm:grid-cols-2">
 <div>
 <label className="field-label" htmlFor="proxy-user">Username</label>
 <input id="proxy-user" className="input mt-1" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
 </div>
 <div>
 <label className="field-label" htmlFor="proxy-pass">Password</label>
 <input id="proxy-pass" className="input mt-1" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
 </div>
 </div>
 {proxy?.hasAuth && (
 <label className="flex items-center gap-2 text-[12px] text-ink-600">
 <input type="checkbox" checked={clearAuth} onChange={(e) => setClearAuth(e.target.checked)} />
 {t("proxies.remove_credentials")}
 </label>
 )}
 <p className="field-hint">{t("proxies.credentials_hint")}</p>
 </div>
 </div>
 {error && <p role="alert" className="text-[12px] text-danger-600">{error}</p>}
 <div className="flex justify-end gap-2">
 <button type="button" className="btn btn-secondary btn-sm" onClick={close}>{t("tools.cancel")}</button>
 <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !poolId}>{busy ? "Saving" : proxy ? t("proxies.edit_proxy") : t("proxies.add_proxy")}</button>
 </div>
 </form>
 );
}

function AssignmentRow({ target, scope, pools }: { target: ScopedTarget; scope: "provider" | "media" | "key"; pools: PoolView[] }) {
 const { t } = useLocale();
 const router = useRouter();
 const [mode, setMode] = useState(target.proxyMode);
 const [poolId, setPoolId] = useState(target.proxyPoolId || "");
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState<string | null>(null);

 async function apply(nextMode: string, nextPool: string) {
 setBusy(true);
 setError(null);
 const keyScope = scope === "key" ? "key" : "provider";
 const res =
 nextMode === "inherit"
 ? await send(
 `/api/admin/proxies/assignments?scope=${keyScope}&targetId=${encodeURIComponent(target.id)}`,
 "DELETE"
 )
 : await send("/api/admin/proxies/assignments", "PUT", {
 scope: keyScope,
 targetId: target.id,
 mode: nextMode === "direct" ? "direct" : "pool",
 poolId: nextMode === "pool" ? nextPool : null,
 });
 setBusy(false);
 if (!res.ok) {
 setError(res.error || t("proxies.save_failed"));
 return;
 }
 router.refresh();
 }

 return (
 <div className="flex flex-wrap items-center gap-2 py-2">
 <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-800">{target.name}</span>
 {error && <span className="text-[11px] text-danger-600">{error}</span>}
 <select
 className="select w-auto text-[12px]"
 value={mode}
 disabled={busy}
 aria-label={`Proxy mode for ${target.name}`}
 onChange={(e) => {
 setMode(e.target.value as ScopedTarget["proxyMode"]);
 if (e.target.value !== "pool") void apply(e.target.value, "");
 }}
 >
 <option value="inherit">{t("proxies.mode_inherit")}</option>
 <option value="direct">{t("proxies.mode_direct")}</option>
 <option value="pool">{t("proxies.mode_pool")}</option>
 </select>
 {mode === "pool" && (
 <select
 className="select w-auto text-[12px]"
 value={poolId}
 disabled={busy}
 aria-label={`Proxy pool for ${target.name}`}
 onChange={(e) => {
 setPoolId(e.target.value);
 void apply("pool", e.target.value);
 }}
 >
 <option value="">{t("proxies.select_pool")}</option>
 {pools.map((pool) => (
 <option key={pool.id} value={pool.id}>{pool.name}</option>
 ))}
 </select>
 )}
 </div>
 );
}

export function ProxyManager({ pools, proxies, providers, mediaProviders, keys }: Props) {
 const { t } = useLocale();
 const router = useRouter();
 const [busyId, setBusyId] = useState<string | null>(null);
 const [notice, setNotice] = useState<string | null>(null);
 const [filter, setFilter] = useState("");

 const filtered = useMemo(() => {
 const needle = filter.trim().toLowerCase();
 if (!needle) return proxies;
 return proxies.filter((p) =>
 [p.label, p.host, String(p.port), p.protocol, pools.find((pool) => pool.id === p.poolId)?.name || ""]
 .join(" ")
 .toLowerCase()
 .includes(needle)
 );
 }, [proxies, filter, pools]);

 async function testProxy(proxy: ProxyView) {
 setBusyId(proxy.id);
 setNotice(null);
 const res = await send(`/api/admin/proxies/${proxy.id}/test`, "POST", {});
 setBusyId(null);
 if (!res.ok) {
 setNotice(res.error || t("proxies.test_failed"));
 return;
 }
 const data = res.data;
 const result = data?.result;
 if (result?.ok) {
 setNotice(
 t("proxies.reachable_in", {
 label: proxy.label,
 ms: String(result.latencyMs),
 exit: result.exitIp ? `, exit ${result.exitIp}` : ""
 })
 );
 } else {
 setNotice(t("proxies.unreachable", { label: proxy.label, msg: result?.message || "unreachable" }));
 }
 router.refresh();
 }

 async function toggle(proxy: ProxyView) {
 setBusyId(proxy.id);
 await send(`/api/admin/proxies/${proxy.id}`, "PATCH", { enabled: !proxy.enabled, resetCooldown: !proxy.enabled });
 setBusyId(null);
 router.refresh();
 }

 async function remove(proxy: ProxyView) {
 if (!window.confirm(t("proxies.delete_confirm_proxy", { label: proxy.label }))) return;
 setBusyId(proxy.id);
 const res = await send(`/api/admin/proxies/${proxy.id}`, "DELETE");
 setBusyId(null);
 if (!res.ok) setNotice(res.error || t("proxies.delete_failed"));
 router.refresh();
 }

 async function removePool(pool: PoolView) {
 if (!window.confirm(t("proxies.delete_confirm_pool", { name: pool.name }))) return;
 const res = await send(`/api/admin/proxies/pools/${pool.id}`, "DELETE");
 if (!res.ok) setNotice(res.error || t("proxies.delete_failed"));
 router.refresh();
 }

 function healthBadge(proxy: ProxyView, now: number): { label: string; cls: string } {
 if (proxy.cooldownUntil > now) return { label: t("proxies.cooling_down"), cls: "badge-warning" };
 if (proxy.successRate !== null && proxy.successRate < 50) return { label: t("proxies.failed"), cls: "badge-danger" };
 if (proxy.requests === 0) return { label: t("proxies.untested"), cls: "badge-neutral" };
 if (proxy.successRate !== null) return { label: proxy.successRate >= 80 ? "ok" : "degraded", cls: proxy.successRate >= 80 ? "badge-success" : "badge-warning" };
 return { label: "n/a", cls: "badge-neutral" };
 }

 const now = Date.now();

 return (
 <div className="space-y-5">
 {notice && (
 <p role="status" className="rounded-md border border-line-subtle bg-surface-card px-3 py-2 text-[12px] text-ink-700 shadow-e1">
 {notice}
 </p>
 )}

 <section className="card overflow-hidden" aria-labelledby="pools-title">
 <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-4 py-3">
 <h2 id="pools-title" className="text-[13px] font-semibold text-ink-900">{t("proxies.pools")}</h2>
 <Dialog
 trigger={<><Icon name="plus" size={14} /> {t("proxies.new_pool")}</>}
 triggerClassName="btn btn-primary btn-sm"
 title={t("proxies.pool_create_title")}
 description={t("proxies.pool_create_sub")}
 >
 <PoolForm />
 </Dialog>
 </div>
 {pools.length === 0 ? (
 <div className="px-4 py-10 text-center">
 <Icon name="network" size={22} className="mx-auto text-ink-300" />
 <p className="mt-2 text-[13px] font-medium text-ink-800">{t("proxies.no_pool_yet")}</p>
 <p className="mt-1 text-[12px] text-ink-500">{t("proxies.no_pool_hint")}</p>
 </div>
 ) : (
 <ul className="divide-y divide-[color:var(--line-subtle)]">
 {pools.map((pool) => (
 <li key={pool.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
 <span className="min-w-0 flex-1">
 <span className="block truncate text-[13px] font-medium text-ink-900">{pool.name}</span>
 <span className="text-[11px] text-ink-500">
 {pool.strategy} · {pool.usable}/{pool.total} {t("proxies.usable", { usable: String(pool.usable), total: String(pool.total) })}
 </span>
 </span>
 <span className={"badge " + (pool.enabled ? "badge-success" : "badge-neutral")}>{pool.enabled ? t("proxies.enabled_label") : "paused"}</span>
 <Dialog
 trigger={<Icon name="pencil" size={13} />}
 triggerClassName="btn btn-ghost btn-sm"
 triggerAriaLabel={`Edit ${pool.name}`}
 title={t("proxies.pool_edit_title")}
 >
 <PoolForm pool={pool} />
 </Dialog>
 <button
 type="button"
 className="btn btn-ghost btn-sm"
 onClick={() => removePool(pool)}
 disabled={busyId === pool.id}
 aria-label={`Delete pool ${pool.name}`}
 >
 <Icon name="trash-2" size={13} />
 </button>
 </li>
 ))}
 </ul>
 )}
 </section>

 <section className="card overflow-hidden" aria-labelledby="proxies-title">
 <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-4 py-3">
 <h2 id="proxies-title" className="text-[13px] font-semibold text-ink-900">{t("proxies.proxy_entries")}</h2>
 <div className="flex items-center gap-2">
 <input
 className="input w-40 text-[12px]"
 placeholder={t("proxies.filter_placeholder")}
 value={filter}
 onChange={(e) => setFilter(e.target.value)}
 aria-label={t("proxies.filter_proxies")}
 />
 <Dialog
 trigger={<><Icon name="plus" size={14} /> {t("proxies.add_proxy")}</>}
 triggerClassName="btn btn-primary btn-sm"
 title={t("proxies.proxy_form_title")}
 description={t("proxies.proxy_form_sub")}
 >
 <ProxyForm pools={pools} />
 </Dialog>
 </div>
 </div>
 {filtered.length === 0 ? (
 <div className="px-4 py-10 text-center">
 <Icon name="server" size={22} className="mx-auto text-ink-300" />
 <p className="mt-2 text-[13px] font-medium text-ink-800">{filter ? t("proxies.no_match") : t("proxies.no_proxy_yet")}</p>
 <p className="mt-1 text-[12px] text-ink-500">{filter ? t("proxies.no_match_hint") : t("proxies.no_proxy_hint")}</p>
 </div>
 ) : (
 <div role="region" aria-label={t("proxies.proxy_entries")} tabIndex={0} className="overflow-x-auto">
 <table className="w-full min-w-[640px] text-left text-[12.5px]">
 <thead>
 <tr className="border-b border-line-subtle text-[11px] text-ink-400">
 <th scope="col" className="px-4 py-2">{t("proxies.col_label")}</th>
 <th scope="col" className="px-4 py-2">{t("proxies.col_endpoint")}</th>
 <th scope="col" className="px-4 py-2">{t("proxies.col_pool")}</th>
 <th scope="col" className="px-4 py-2">{t("proxies.col_health")}</th>
 <th scope="col" className="px-4 py-2">{t("proxies.col_success")}</th>
 <th scope="col" className="px-4 py-2 text-right">{t("proxies.col_actions")}</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[color:var(--line-subtle)]">
 {filtered.map((proxy) => {
 const pool = pools.find((p) => p.id === proxy.poolId);
 const badge = healthBadge(proxy, now);
 const isOrphan = !pool;
 return (
 <tr key={proxy.id} className={proxy.enabled ? "" : "opacity-55"}>
 <td className="px-4 py-2.5">
 <div className="flex items-center gap-2">
 <span className="font-medium text-ink-900">{proxy.label}</span>
 {isOrphan && <span className="badge badge-danger">{t("proxies.orphan")}</span>}
 {proxy.hasAuth && <span className="badge badge-neutral">{t("proxies.auth")}</span>}
 </div>
 {proxy.lastExitIp && <span className="block font-mono text-[10.5px] text-ink-400">{proxy.lastExitIp}</span>}
 </td>
 <td className="px-4 py-2.5 font-mono text-[11.5px] text-ink-700">
 {proxy.protocol}://{proxy.host}:{proxy.port}
 </td>
 <td className="px-4 py-2.5 text-[11.5px] text-ink-600">{pool?.name || "—"}</td>
 <td className="px-4 py-2.5">
 <span className={"badge " + badge.cls}>{badge.label}</span>
 </td>
 <td className="px-4 py-2.5 font-mono text-[11.5px] text-ink-700">
 {proxy.successRate === null ? "n/a" : `${proxy.successRate}%`}
 <span className="ml-1 text-[10.5px] text-ink-400">({proxy.requests})</span>
 </td>
 <td className="px-4 py-2.5">
 <div className="flex justify-end gap-1">
 <button type="button" className="btn btn-secondary btn-sm" onClick={() => testProxy(proxy)} disabled={busyId === proxy.id}>
 {busyId === proxy.id ? t("proxies.testing") : t("proxies.test")}
 </button>
 <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggle(proxy)} disabled={busyId === proxy.id}>
 {proxy.enabled ? t("proxies.disable") : t("proxies.enable")}
 </button>
 <Dialog
 trigger={<Icon name="pencil" size={13} />}
 triggerClassName="btn btn-ghost btn-sm"
 triggerAriaLabel={`Edit ${proxy.label}`}
 title={t("proxies.edit_proxy")}
 >
 <ProxyForm pools={pools} proxy={proxy} />
 </Dialog>
 <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(proxy)} disabled={busyId === proxy.id} aria-label={t("proxies.delete_confirm_proxy", { label: proxy.label })}>
 <Icon name="trash-2" size={13} />
 </button>
 </div>
 </td>
 </tr>
 );
 })}
 </tbody>
 </table>
 </div>
 )}
 </section>

 <section className="card p-4" aria-labelledby="overrides-title">
 <h2 id="overrides-title" className="text-[13px] font-semibold text-ink-900">{t("proxies.provider_overrides")}</h2>
 <p className="mt-1 text-[11.5px] text-ink-500">{t("proxies.provider_overrides_detail")}</p>
 <div className="mt-3 space-y-1">
 {providers.length === 0 ? (
 <p className="text-[12px] text-ink-400">{t("proxies.no_chat_provider")}</p>
 ) : (
 providers.map((p) => (
 <AssignmentRow key={p.id} target={p} scope="provider" pools={pools} />
 ))
 )}
 </div>
 <h2 className="mt-4 text-[13px] font-semibold text-ink-900">{t("proxies.media_providers")}</h2>
 <div className="mt-2 space-y-1">
 {mediaProviders.length === 0 ? (
 <p className="text-[12px] text-ink-400">{t("proxies.no_provider_configured_media", { default: t("media.none_configured") })}</p>
 ) : (
 mediaProviders.map((p) => (
 <AssignmentRow key={p.id} target={p} scope="media" pools={pools} />
 ))
 )}
 </div>
 <h2 className="mt-4 text-[13px] font-semibold text-ink-900">{t("proxies.key_overrides")}</h2>
 <p className="mt-1 text-[11.5px] text-ink-500">{t("proxies.key_overrides_detail")}</p>
 <div className="mt-2 space-y-1">
 {keys.length === 0 ? (
 <p className="text-[12px] text-ink-400">{t("proxies.no_api_key_yet")}</p>
 ) : (
 keys.map((k) => (
 <AssignmentRow key={k.id} target={k} scope="key" pools={pools} />
 ))
 )}
 </div>
 </section>

 <section className="card p-4" aria-labelledby="help-title">
 <h2 id="help-title" className="text-[13px] font-semibold text-ink-900">{t("proxies.selection_help_title")}</h2>
 <ol className="mt-2 list-decimal space-y-1 pl-5 text-[12px] leading-relaxed text-ink-600">
 <li>{t("proxies.selection_help_1")}</li>
 <li>{t("proxies.selection_help_2")}</li>
 <li>{t("proxies.selection_help_3")}</li>
 <li>{t("proxies.selection_help_4")} <code className="font-mono">api.ipify.org</code> {t("proxies.selection_help_4_tail", { default: "and records the exit address." })}</li>
 </ol>
 </section>
 </div>
 );
}
