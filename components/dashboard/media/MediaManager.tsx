"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Dialog, useDialog } from "@/components/ui/Dialog";
import { useLocale } from "@/components/i18n/LocaleProvider";

export interface MediaView {
 id: string;
 name: string;
 category: string;
 type: string;
 baseUrl: string;
 models: string[];
 enabled: boolean;
 createdAt: number;
 lastTestAt: number | null;
 lastTestOk: boolean | null;
 proxyPoolId: string | null;
 proxyMode: "inherit" | "pool" | "direct";
 keyMasked: string;
 keyPresent: boolean;
}

export interface PoolOption {
 id: string;
 name: string;
}

const CATEGORIES = [
 { id: "image", key: "media.cat_image" },
 { id: "tts", key: "media.cat_tts" },
 { id: "stt", key: "media.cat_stt" },
 { id: "embeddings", key: "media.cat_embeddings" },
 { id: "video", key: "media.cat_video" },
];

const TYPES = [
 { id: "openai", key: "media.type_openai", base: "https://api.openai.com" },
 { id: "gemini", key: "media.type_gemini", base: "https://generativelanguage.googleapis.com" },
 { id: "elevenlabs", key: "media.type_elevenlabs", base: "https://api.elevenlabs.io" },
 { id: "stability", key: "media.type_stability", base: "https://api.stability.ai" },
 { id: "custom", key: "media.type_custom", base: "" },
];

async function send(path: string, method: string, body?: unknown) {
 const res = await fetch(path, {
 method,
 headers: body === undefined ? undefined : { "content-type": "application/json" },
 body: body === undefined ? undefined : JSON.stringify(body),
 });
 const json = await res.json().catch(() => null);
 if (!res.ok) return { ok: false, data: null, error: json?.error?.message || `HTTP ${res.status}` };
 return { ok: true, data: json, error: undefined };
}

function MediaForm({ provider, pools }: { provider?: MediaView; pools: PoolOption[] }) {
 const { t } = useLocale();
 const router = useRouter();
 const { close } = useDialog();
 const [name, setName] = useState(provider?.name || "");
 const [category, setCategory] = useState(provider?.category || "image");
 const [type, setType] = useState(provider?.type || "openai");
 const [baseUrl, setBaseUrl] = useState(provider?.baseUrl || TYPES[0].base);
 const [apiKey, setApiKey] = useState("");
 const [models, setModels] = useState((provider?.models || []).join("\n"));
 const [headers, setHeaders] = useState("");
 const [enabled, setEnabled] = useState(provider?.enabled ?? true);
 const [proxyMode, setProxyMode] = useState(provider?.proxyMode || "inherit");
 const [proxyPoolId, setProxyPoolId] = useState(provider?.proxyPoolId || "");
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState<string | null>(null);

 function changeType(next: string) {
 setType(next);
 const preset = TYPES.find((entry) => entry.id === next);
 if (preset?.base && (!baseUrl || TYPES.some((entry) => entry.base === baseUrl))) setBaseUrl(preset.base);
 }

 async function submit(event: React.FormEvent) {
 event.preventDefault();
 if (busy) return;
 setBusy(true);
 setError(null);
 const modelList = models.split(/\r?\n/).map((m) => m.trim()).filter(Boolean);
 const payload: Record<string, unknown> = {
 name,
 category,
 type,
 baseUrl,
 models: modelList,
 enabled,
 proxyMode,
 proxyPoolId: proxyMode === "pool" ? proxyPoolId : undefined,
 };
 if (apiKey.trim()) payload.apiKey = apiKey.trim();
 if (headers.trim()) {
 const parsed: Record<string, string> = {};
 for (const line of headers.split(/\r?\n/)) {
 const idx = line.indexOf(":");
 if (idx === -1) continue;
 const key = line.slice(0, idx).trim();
 const value = line.slice(idx + 1).trim();
 if (key && value) parsed[key] = value;
 }
 payload.headers = parsed;
 }
 const res = provider
 ? await send(`/api/admin/media/${provider.id}`, "PATCH", payload)
 : await send("/api/admin/media", "POST", payload);
 setBusy(false);
 if (!res.ok) {
 setError(res.error || t("media.save_failed", { default: "Could not save the provider." }));
 return;
 }
 close();
 router.refresh();
 }

 return (
 <form onSubmit={submit} className="space-y-4" noValidate>
 <div className="grid gap-3 sm:grid-cols-2">
 <div>
 <label className="field-label" htmlFor="media-name">{t("media.name_label")}</label>
 <input id="media-name" className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
 </div>
 <div>
 <label className="field-label" htmlFor="media-category">{t("media.category_label")}</label>
 <select id="media-category" className="select mt-1" value={category} onChange={(e) => setCategory(e.target.value)}>
 {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.key)}</option>)}
 </select>
 </div>
 <div className="grid gap-3 sm:grid-cols-2">
 <div>
 <label className="field-label" htmlFor="media-type">{t("media.api_shape")}</label>
 <select id="media-type" className="select mt-1" value={type} onChange={(e) => changeType(e.target.value)}>
 {TYPES.map((entry) => <option key={entry.id} value={entry.id}>{t(entry.key)}</option>)}
 </select>
 </div>
 <div>
 <label className="field-label" htmlFor="media-base">{t("media.base_url")}</label>
 <input id="media-base" className="input mt-1 font-mono text-[12px]" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} required />
 </div>
 <div>
 <label className="field-label" htmlFor="media-key">
 {t("media.api_key")} {provider && <span className="text-ink-400">({provider.keyMasked})</span>}
 </label>
 <input
 id="media-key"
 className="input mt-1 font-mono text-[12px]"
 value={apiKey}
 onChange={(e) => setApiKey(e.target.value)}
 type="password"
 autoComplete="new-password"
 placeholder={provider ? t("media.api_key_keep_hint") : ""}
 required={!provider}
 />
 </div>
 <div>
 <label className="field-label" htmlFor="media-models">{t("media.models_label")}</label>
 <textarea
 id="media-models"
 className="textarea mt-1 font-mono text-[12px]"
 rows={3}
 value={models}
 onChange={(e) => setModels(e.target.value)}
 placeholder="gpt-image-1"
 required
 />
 <p className="field-hint">{t("media.models_hint")}</p>
 </div>
 <div>
 <label className="field-label" htmlFor="media-headers">{t("media.extra_headers")}</label>
 <textarea
 id="media-headers"
 className="textarea mt-1 font-mono text-[12px]"
 rows={2}
 value={headers}
 onChange={(e) => setHeaders(e.target.value)}
 placeholder="x-api-version: 2024-01-01"
 />
 </div>
 <div className="grid gap-3 sm:grid-cols-2">
 <div>
 <label className="field-label" htmlFor="media-proxy">{t("media.outbound_route")}</label>
 <select id="media-proxy" className="select mt-1" value={proxyMode} onChange={(e) => setProxyMode(e.target.value as MediaView["proxyMode"])}>
 <option value="inherit">{t("proxies.mode_inherit")}</option>
 <option value="direct">{t("proxies.mode_direct")}</option>
 <option value="pool">{t("proxies.mode_pool")}</option>
 </select>
 </div>
 {proxyMode === "pool" && (
 <div>
 <label className="field-label" htmlFor="media-pool">{t("proxies.col_pool")}</label>
 <select id="media-pool" className="select mt-1" value={proxyPoolId} onChange={(e) => setProxyPoolId(e.target.value)} required>
 <option value="">{t("proxies.select_pool")}</option>
 {pools.map((pool) => <option key={pool.id} value={pool.id}>{pool.name}</option>)}
 </select>
 </div>
 )}
 </div>
 </div>
 <label className="flex items-center gap-2 text-[12.5px] text-ink-700">
 <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
 {t("media.provider_enabled")}
 </label>
 {error && <p role="alert" className="text-[12px] text-danger-600">{error}</p>}
 <div className="flex justify-end gap-2">
 <button type="button" className="btn btn-secondary btn-sm" onClick={close}>{t("tools.cancel")}</button>
 <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
 {busy ? "Saving" : provider ? t("media.save_provider") : t("media.add_provider")}
 </button>
 </div>
 </div>
 </form>
 );
}

export function MediaManager({ providers, pools }: { providers: MediaView[]; pools: PoolOption[] }) {
 const { t } = useLocale();
 const router = useRouter();
 const [busyId, setBusyId] = useState<string | null>(null);
 const [notice, setNotice] = useState<string | null>(null);

 async function test(provider: MediaView) {
 setBusyId(provider.id);
 setNotice(null);
 const res = await send(`/api/admin/media/${provider.id}/test`, "POST", {});
 setBusyId(null);
 if (!res.ok) {
 setNotice(res.error || t("media.test_failed"));
 return;
 }
 const result = res.data?.result;
 setNotice(result?.message ? `${provider.name}: ${result.message}` : `${provider.name}: ${t("media.no_response")}`);
 router.refresh();
 }

 async function toggle(provider: MediaView) {
 setBusyId(provider.id);
 await send(`/api/admin/media/${provider.id}`, "PATCH", { enabled: !provider.enabled });
 setBusyId(null);
 router.refresh();
 }

 async function remove(provider: MediaView) {
 if (!window.confirm(t("media.delete_confirm", { name: provider.name }))) return;
 setBusyId(provider.id);
 const res = await send(`/api/admin/media/${provider.id}`, "DELETE");
 setBusyId(null);
 if (!res.ok) setNotice(res.error || t("media.delete_failed"));
 router.refresh();
 }

 const grouped = CATEGORIES.map((category) => ({
 id: category.id,
 key: category.key,
 rows: providers.filter((p) => p.category === category.id),
 }));

 return (
 <div className="space-y-5">
 <div className="flex flex-wrap items-center justify-between gap-2">
 <p className="text-[12px] text-ink-500">
 {providers.length === 0
 ? t("media.no_provider_configured")
 : t("media.provider_count", { count: String(providers.length), s: providers.length === 1 ? "" : "s" })}
 </p>
 <Dialog
 trigger={<><Icon name="plus" size={14} /> {t("media.add_provider")}</>}
 triggerClassName="btn btn-primary btn-sm"
 title={t("media.add_provider_title")}
 description={t("media.add_provider_sub")}
 >
 <MediaForm pools={pools} />
 </Dialog>
 </div>

 {notice && (
 <p role="status" className="rounded-md border border-line-subtle bg-surface-card px-3 py-2 text-[12px] text-ink-700 shadow-e1">{notice}</p>
 )}

 {providers.length === 0 ? (
 <div className="card grid place-items-center border-dashed px-4 py-16 text-center">
 <Icon name="image" size={22} className="text-ink-300" />
 <h2 className="mt-2 text-[14px] font-semibold text-ink-900">{t("media.empty_title")}</h2>
 <p className="mt-1 max-w-[46ch] text-[12px] leading-relaxed text-ink-500">
 {t("media.empty_sub")}
 </p>
 </div>
 ) : (
 grouped.map((group) => (
 <section key={group.id} className="card overflow-hidden" aria-labelledby={`media-${group.id}`}>
 <div className="flex items-center justify-between gap-2 border-b border-line-subtle px-4 py-3">
 <h2 id={`media-${group.id}`} className="text-[13px] font-semibold text-ink-900">{t(group.key)}</h2>
 <span className="badge badge-neutral">{group.rows.length}</span>
 </div>
 {group.rows.length === 0 ? (
 <p className="px-4 py-4 text-[12px] text-ink-500">{t("media.none_configured")}</p>
 ) : (
 <ul className="divide-y divide-[color:var(--line-subtle)]">
 {group.rows.map((provider) => (
 <li key={provider.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
 <div className="min-w-0 flex-1">
 <p className="flex items-center gap-2 text-[13px] font-medium text-ink-900">
 {provider.name}
 <span className="badge badge-neutral">{provider.type}</span>
 {!provider.enabled && <span className="badge badge-warning">{t("media.paused", { default: "paused" })}</span>}
 </p>
 <p className="mt-0.5 truncate font-mono text-[11px] text-ink-500">{provider.baseUrl}</p>
 <p className="mt-0.5 text-[11px] text-ink-500">
 {provider.models.length > 0 ? provider.models.join(", ") : t("media.no_models", { default: "no models" })} · key {provider.keyMasked}
 {provider.lastTestOk === true
 ? ` · ${t("media.last_test_ok", { default: "last test ok" })}`
 : provider.lastTestOk === false
 ? ` · ${t("media.last_test_failed", { default: "last test failed" })}`
 : ""}
 </p>
 </div>
 <button type="button" className="btn btn-secondary btn-sm" onClick={() => test(provider)} disabled={busyId === provider.id}>
 {busyId === provider.id ? t("media.testing") : t("media.test")}
 </button>
 <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggle(provider)} disabled={busyId === provider.id}>
 {provider.enabled ? t("media.disable") : t("media.enable")}
 </button>
 <Dialog
 trigger={<Icon name="pencil" size={13} />}
 triggerClassName="btn btn-ghost btn-sm"
 triggerAriaLabel={`${t("media.edit_provider", {})} ${provider.name}`}
 title={t("media.edit_provider")}
 >
 <MediaForm provider={provider} pools={pools} />
 </Dialog>
 <button type="button" className="btn btn-ghost btn-sm text-danger-600" onClick={() => remove(provider)} aria-label={t("media.delete_confirm", { name: provider.name })}>
 <Icon name="trash-2" size={13} />
 </button>
 </li>
 ))}
 </ul>
 )}
 </section>
 ))
 )}

 <section className="card p-4" aria-labelledby="media-routes">
 <h2 id="media-routes" className="text-[13px] font-semibold text-ink-900">{t("media.routes_title")}</h2>
 <div className="mt-2 overflow-x-auto" role="region" aria-label={t("media.routes_title")} tabIndex={0}>
 <table className="data-table w-full min-w-[520px]">
 <thead>
 <tr><th>Route</th><th>{t("media.category_label")}</th><th>{t("media.notes", { default: "Notes" })}</th></tr>
 </thead>
 <tbody>
 <tr><td className="font-mono text-[11.5px]">POST /v1/images/generations</td><td>{t("media.cat_image")}</td><td>{t("media.route_note_image_gen")}</td></tr>
 <tr><td className="font-mono text-[11.5px]">POST /v1/images/edits</td><td>{t("media.cat_image")}</td><td>{t("media.route_note_image_edit")}</td></tr>
 <tr><td className="font-mono text-[11.5px]">POST /v1/audio/speech</td><td>{t("media.cat_tts")}</td><td>{t("media.route_note_speech")}</td></tr>
 <tr><td className="font-mono text-[11.5px]">POST /v1/audio/transcriptions</td><td>{t("media.cat_stt")}</td><td>{t("media.route_note_transcription")}</td></tr>
 </tbody>
 </table>
 </div>
 </section>
 </div>
 );
}
