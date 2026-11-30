"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Dialog, useDialog } from "@/components/ui/Dialog";
import { useLocale } from "@/components/i18n/LocaleProvider";

export interface PromptView {
 id: string;
 name: string;
 description: string;
 tags: string[];
 enabled: boolean;
 currentVersion: number;
 currentContent: string;
 createdAt: number;
 updatedAt: number;
}

export interface PromptVersionView {
 id: string;
 promptId: string;
 version: number;
 content: string;
 createdAt: number;
 note?: string;
}

export interface BindingView {
 id: string;
 promptId: string;
 scope: "global" | "combo" | "key" | "model";
 targetId: string;
 mode: "prepend" | "append" | "replace" | "if-missing";
 priority: number;
 enabled: boolean;
}

interface Props {
 prompts: PromptView[];
 versions: PromptVersionView[];
 bindings: BindingView[];
 comboModels: string[];
 modelIds: string[];
 keys: { id: string; name: string }[];
}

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

function parseTags(value: string): string[] {
 return value
 .split(",")
 .map((tag) => tag.trim())
 .filter(Boolean)
 .slice(0, 12);
}

function PromptForm({ prompt }: { prompt?: PromptView }) {
 const { t } = useLocale();
 const router = useRouter();
 const { close } = useDialog();
 const [name, setName] = useState(prompt?.name || "");
 const [description, setDescription] = useState(prompt?.description || "");
 const [tags, setTags] = useState((prompt?.tags || []).join(", "));
 const [content, setContent] = useState(prompt?.currentContent || "");
 const [enabled, setEnabled] = useState(prompt?.enabled ?? true);
 const [note, setNote] = useState("");
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState<string | null>(null);

 async function submit(event: React.FormEvent) {
 event.preventDefault();
 if (busy) return;
 setBusy(true);
 setError(null);
 if (!prompt) {
 const res = await send("/api/admin/prompts", "POST", {
 name,
 description,
 tags: parseTags(tags),
 content,
 note: note || undefined,
 });
 setBusy(false);
 if (!res.ok) return setError(res.error || t("prompts.create_failed"));
 close();
 router.refresh();
 return;
 }

 const meta = await send(`/api/admin/prompts/${prompt.id}`, "PATCH", {
 name,
 description,
 tags: parseTags(tags),
 enabled,
 });
 if (!meta.ok) {
 setBusy(false);
 return setError(meta.error || t("prompts.save_failed"));
 }
 if (content !== prompt.currentContent) {
 const version = await send(`/api/admin/prompts/${prompt.id}/versions`, "POST", {
 content,
 note: note || undefined,
 });
 if (!version.ok) {
 setBusy(false);
 return setError(version.error || t("prompts.version_failed"));
 }
 setBusy(false);
 close();
 router.refresh();
 }
 }

 return (
 <form onSubmit={submit} className="space-y-4" noValidate>
 <div className="grid gap-3 sm:grid-cols-2">
 <div>
 <label className="field-label" htmlFor="prompt-name">{t("prompts.name_label")}</label>
 <input id="prompt-name" className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
 </div>
 <div>
 <label className="field-label" htmlFor="prompt-tags">{t("prompts.tags_label")}</label>
 <input id="prompt-tags" className="input mt-1" value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t("prompts.tags_placeholder")} />
 </div>
 <div>
 <label className="field-label" htmlFor="prompt-desc">{t("prompts.description_label")}</label>
 <input id="prompt-desc" className="input mt-1" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={400} />
 </div>
 <div>
 <label className="field-label" htmlFor="prompt-content">{t("prompts.system_prompt_label")}</label>
 <textarea id="prompt-content" className="textarea mt-1 font-mono text-[12px]" rows={8} value={content} onChange={(e) => setContent(e.target.value)} required />
 <p className="field-hint">{t("prompts.version_hint")}</p>
 </div>
 {prompt && (
 <>
 <div>
 <label className="field-label" htmlFor="prompt-note">{t("prompts.version_note_label")}</label>
 <input id="prompt-note" className="input mt-1" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
 </div>
 <label className="flex items-center gap-2 text-[12.5px] text-ink-700">
 <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
 {t("prompts.prompt_enabled")}
 </label>
</>
 )}
 </div>
 {error && <p role="alert" className="text-[12px] text-danger-600">{error}</p>}
 <div className="flex justify-end gap-2">
 <button type="button" className="btn btn-secondary btn-sm" onClick={close}>{t("tools.cancel")}</button>
 <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving" : prompt ? t("prompts.save_button") : t("prompts.create_button")}</button>
 </div>
 </form>
 );
}

function BindingForm({ prompt, comboModels, modelIds, keys }: { prompt: PromptView; comboModels: string[]; modelIds: string[]; keys: { id: string; name: string }[] }) {
 const { t } = useLocale();
 const router = useRouter();
 const { close } = useDialog();
 const [scope, setScope] = useState<BindingView["scope"]>("global");
 const [targetId, setTargetId] = useState("");
 const [mode, setMode] = useState<BindingView["mode"]>("prepend");
 const [priority, setPriority] = useState("100");
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState<string | null>(null);

 const targets =
 scope === "combo"
 ? comboModels.map((m) => ({ id: m, label: m }))
 : scope === "model"
 ? modelIds.map((m) => ({ id: m, label: m }))
 : scope === "key"
 ? keys.map((k) => ({ id: k.id, label: k.name }))
 : [];

 async function submit(event: React.FormEvent) {
 event.preventDefault();
 if (busy) return;
 setBusy(true);
 setError(null);
 const res = await send("/api/admin/prompts/bindings", "POST", {
 promptId: prompt.id,
 scope,
 targetId: scope === "global" ? "" : targetId,
 mode,
 priority: Number(priority),
 });
 setBusy(false);
 if (!res.ok) return setError(res.error || t("prompts.binding_failed"));
 close();
 router.refresh();
 }

 return (
 <form onSubmit={submit} className="space-y-4" noValidate>
 <div className="grid gap-3 sm:grid-cols-2">
 <div>
 <label className="field-label" htmlFor="bind-scope">{t("prompts.scope_label")}</label>
 <select id="bind-scope" className="select mt-1" value={scope} onChange={(e) => { setScope(e.target.value as BindingView["scope"]); setTargetId(""); }}>
 <option value="global">{t("prompts.scope_global")}</option>
 <option value="combo">{t("prompts.scope_combo")}</option>
 <option value="model">{t("prompts.scope_model")}</option>
 <option value="key">{t("prompts.scope_key")}</option>
 </select>
 </div>
 <div>
 <label className="field-label" htmlFor="bind-mode">{t("prompts.mode_label")}</label>
 <select id="bind-mode" className="select mt-1" value={mode} onChange={(e) => setMode(e.target.value as BindingView["mode"])}>
 <option value="prepend">{t("prompts.mode_prepend")}</option>
 <option value="append">{t("prompts.mode_append")}</option>
 <option value="replace">{t("prompts.mode_replace")}</option>
 <option value="if-missing">{t("prompts.mode_if_missing")}</option>
 </select>
 </div>
 {scope !== "global" && (
 <div>
 <label className="field-label" htmlFor="bind-target">{t("prompts.target_label")}</label>
 <select id="bind-target" className="select mt-1" value={targetId} onChange={(e) => setTargetId(e.target.value)} required>
 <option value="">{t("prompts.target_select")}</option>
 {targets.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
 </select>
 </div>
 )}
 <div>
 <label className="field-label" htmlFor="bind-priority">{t("prompts.priority_label")}</label>
 <input id="bind-priority" className="input mt-1" value={priority} onChange={(e) => setPriority(e.target.value)} inputMode="numeric" />
 <p className="field-hint">{t("prompts.priority_hint")}</p>
 </div>
 </div>
 {error && <p role="alert" className="text-[12px] text-danger-600">{error}</p>}
 <div className="flex justify-end gap-2">
 <button type="button" className="btn btn-secondary btn-sm" onClick={close}>{t("tools.cancel")}</button>
 <button type="submit" className="btn btn-primary btn-sm" disabled={busy || (scope !== "global" && !targetId)}>{busy ? "Saving" : t("prompts.add_binding")}</button>
 </div>
 </form>
 );
}

export function PromptManager({ prompts, versions, bindings, comboModels, modelIds, keys }: Props) {
 const { t } = useLocale();
 const router = useRouter();
 const [openId, setOpenId] = useState<string | null>(prompts[0]?.id || null);
 const [busyId, setBusyId] = useState<string | null>(null);
 const [notice, setNotice] = useState<string | null>(null);

 async function remove(prompt: PromptView) {
 if (!window.confirm(t("prompts.delete_confirm", { name: prompt.name }))) return;
 setBusyId(prompt.id);
 const res = await send(`/api/admin/prompts/${prompt.id}`, "DELETE");
 setBusyId(null);
 if (!res.ok) setNotice(res.error || t("prompts.delete_failed"));
 router.refresh();
 }

 async function toggle(prompt: PromptView) {
 setBusyId(prompt.id);
 await send(`/api/admin/prompts/${prompt.id}`, "PATCH", { enabled: !prompt.enabled });
 setBusyId(null);
 router.refresh();
 }

 async function restore(prompt: PromptView, version: number) {
 setBusyId(prompt.id);
 const res = await send(`/api/admin/prompts/${prompt.id}/versions`, "PATCH", { version });
 setBusyId(null);
 if (!res.ok) setNotice(res.error || t("prompts.restore_failed"));
 router.refresh();
 }

 async function toggleBinding(binding: BindingView) {
 setBusyId(binding.id);
 await send(`/api/admin/prompts/bindings/${binding.id}`, "PATCH", { enabled: !binding.enabled });
 setBusyId(null);
 router.refresh();
 }

 async function removeBinding(binding: BindingView) {
 setBusyId(binding.id);
 await send(`/api/admin/prompts/bindings/${binding.id}`, "DELETE");
 setBusyId(null);
 router.refresh();
 }

 function targetLabel(binding: BindingView): string {
 if (binding.scope === "global") return t("prompts.scope_global");
 if (binding.scope === "key") return keys.find((k) => k.id === binding.targetId)?.name || binding.targetId;
 return binding.targetId;
 }

 return (
 <div className="space-y-5">
 <div className="flex flex-wrap items-center justify-between gap-2">
 <p className="text-[12px] text-ink-500">
 {prompts.length === 0
 ? t("prompts.no_stored")
 : t("prompts.count_summary", { prompts: String(prompts.length), bindings: String(bindings.length), s: prompts.length === 1 ? "" : "s", b: bindings.length === 1 ? "" : "s" })}
 </p>
 <Dialog
 trigger={<><Icon name="plus" size={14} /> {t("prompts.new_prompt")}</>}
 triggerClassName="btn btn-primary btn-sm"
 title={t("prompts.create_prompt_title")}
 description={t("prompts.create_prompt_sub")}
 >
 <PromptForm />
 </Dialog>
 </div>

 {notice && <p role="status" className="rounded-md border border-line-subtle bg-surface-card px-3 py-2 text-[12px] text-ink-700 shadow-e1">{notice}</p>}

 {prompts.length === 0 ? (
 <div className="card grid place-items-center border-dashed px-4 py-16 text-center">
 <Icon name="file-text" size={22} className="text-ink-300" />
 <h2 className="mt-2 text-[14px] font-semibold text-ink-900">{t("prompts.empty_title")}</h2>
 <p className="mt-1 max-w-[48ch] text-[12px] leading-relaxed text-ink-500">
 {t("prompts.empty_sub")}
 </p>
 </div>
 ) : (
 prompts.map((prompt) => {
 const history = versions.filter((v) => v.promptId === prompt.id).sort((a, b) => b.version - a.version);
 const attached = bindings.filter((b) => b.promptId === prompt.id);
 const open = openId === prompt.id;
 return (
 <section key={prompt.id} className="card overflow-hidden">
 <div className="flex flex-wrap items-center gap-2 px-4 py-3">
 <button
 type="button"
 className="flex min-w-0 flex-1 items-center gap-2 text-left"
 onClick={() => setOpenId(open ? null : prompt.id)}
 aria-expanded={open}
 >
 <Icon name={open ? "chevron-down" : "chevron-right"} size={15} className="shrink-0 text-ink-400" />
 <span className="min-w-0">
 <span className="flex flex-wrap items-center gap-2">
 <span className="truncate text-[13px] font-semibold text-ink-900">{prompt.name}</span>
 <span className="badge badge-neutral">v{prompt.currentVersion}</span>
 {!prompt.enabled && <span className="badge badge-warning">{t("prompts.disabled_badge", { default: "disabled" })}</span>}
 {prompt.tags.map((tag) => <span key={tag} className="badge badge-brand">{tag}</span>)}
 </span>
 {prompt.description && <span className="mt-0.5 block truncate text-[11.5px] text-ink-500">{prompt.description}</span>}
 </span>
 </button>
 <Dialog
 trigger={<><Icon name="pencil" size={13} /> {t("prompts.edit_action", { default: "Edit" })}</>}
 triggerClassName="btn btn-secondary btn-sm"
 triggerAriaLabel={`${t("prompts.edit_title", { default: "Edit prompt" })} ${prompt.name}`}
 title={t("prompts.edit_title", { default: "Edit prompt" })}
 size="lg"
 >
 <PromptForm prompt={prompt} />
 </Dialog>
 <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggle(prompt)} disabled={busyId === prompt.id}>
 {prompt.enabled ? t("prompts.disable_action", { default: "Disable" }) : t("prompts.enable_action", { default: "Enable" })}
 </button>
 <button type="button" className="btn btn-ghost btn-sm text-danger-600" onClick={() => remove(prompt)} disabled={busyId === prompt.id} aria-label={t("prompts.delete_confirm", { name: prompt.name })}>
 <Icon name="trash-2" size={13} />
 </button>
 </div>

 {open && (
 <div className="border-t border-line-subtle px-4 py-3">
 <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
 <div>
 <h3 className="section-label">{t("prompts.current_content")}</h3>
 <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-line-subtle bg-surface-inset p-3 font-mono text-[11.5px] leading-relaxed text-ink-700">
 {prompt.currentContent || t("prompts.empty_content", { default: "empty" })}
 </pre>
 </div>
 <div>
 <h3 className="section-label">{t("prompts.versions")}</h3>
 <ul className="mt-1 max-h-64 space-y-1 overflow-auto">
 {history.map((version) => (
 <li key={version.id} className="flex items-center gap-2 rounded-sm border border-line-subtle px-2 py-1.5">
 <span className="badge badge-neutral">v{version.version}</span>
 <span className="min-w-0 flex-1 truncate text-[11px] text-ink-500">{version.note || new Date(version.createdAt).toISOString().slice(0, 16).replace("T", " ")}</span>
 {version.version === prompt.currentVersion ? (
 <span className="text-[10.5px] text-success-600">{t("prompts.current_badge")}</span>
 ) : (
 <button
 type="button"
 className="btn btn-ghost btn-sm text-[11px]"
 onClick={() => restore(prompt, version.version)}
 disabled={busyId === prompt.id}
 >
 {t("prompts.make_current")}
 </button>
 )}
 </li>
 ))}
 </ul>
 </div>

 <div className="mt-4">
 <div className="flex items-center justify-between gap-2">
 <h3 className="section-label">{t("prompts.bindings")}</h3>
 <Dialog
 trigger={<><Icon name="plus" size={13} /> {t("prompts.bind_action")}</>}
 triggerClassName="btn btn-secondary btn-sm"
 triggerAriaLabel={t("prompts.bind_title", { name: prompt.name })}
 title={t("prompts.bind_title", { name: prompt.name })}
 >
 <BindingForm prompt={prompt} comboModels={comboModels} modelIds={modelIds} keys={keys} />
 </Dialog>
 </div>
 {attached.length === 0 ? (
 <p className="mt-1 text-[11.5px] text-ink-500">{t("prompts.not_attached")}</p>
 ) : (
 <ul className="mt-1 divide-y divide-[color:var(--line-subtle)]">
 {attached.map((binding) => (
 <li key={binding.id} className="flex flex-wrap items-center gap-2 py-1.5 text-[11.5px]">
 <span className="badge badge-neutral">{binding.scope}</span>
 <span className="min-w-0 flex-1 truncate text-ink-700">{targetLabel(binding)}</span>
 <span className="text-ink-500">{binding.mode}</span>
 <span className="mono-num text-[10.5px] text-ink-400">p{binding.priority}</span>
 <button type="button" className="btn btn-ghost btn-sm text-[11px]" onClick={() => toggleBinding(binding)} disabled={busyId === binding.id}>
 {binding.enabled ? t("prompts.disable_action", { default: "Disable" }) : t("prompts.enable_action", { default: "Enable" })}
 </button>
 <button type="button" className="btn btn-ghost btn-sm text-danger-600" onClick={() => removeBinding(binding)} aria-label={t("prompts.delete_binding", { default: "Delete binding" })}>
 <Icon name="x" size={12} />
 </button>
 </li>
 ))}
 </ul>
 )}
 </div>
 </div>
 </div>
 )}
 </section>
 );
 })
 )}
 </div>
 );
}
