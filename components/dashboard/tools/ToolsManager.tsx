"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, useDialog } from "@/components/ui/Dialog";
import { useLocale } from "@/components/i18n/LocaleProvider";

export interface CatalogTool {
  id: string;
  name: string;
  description: string;
  docsUrl: string;
  apiShape: string;
  configPath: string;
  configFormat: string;
  snippet: string;
  rendered: string;
  install: Record<string, string>;
  notes: string[];
}

export interface CustomTool {
  id: string;
  name: string;
  description: string;
  docsUrl: string;
  apiShape: string;
  configPath: string;
  configFormat: string;
  snippet: string;
  install: Record<string, string>;
  createdAt: number;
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

function CustomForm() {
 const { t } = useLocale();
  const router = useRouter();
  const { close } = useDialog();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [docsUrl, setDocsUrl] = useState("");
  const [apiShape, setApiShape] = useState("OpenAI Chat Completions");
  const [configPath, setConfigPath] = useState("");
  const [configFormat, setConfigFormat] = useState("env");
  const [snippet, setSnippet] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await send("/api/admin/tools", "POST", {
      name,
      description,
      docsUrl,
      apiShape,
      configPath,
      configFormat,
      snippet,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error || t("tools.save_failed"));
    close();
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="tool-name">{t("tools.form_name")}</label>
          <input id="tool-name" className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        </div>
        <div>
          <label className="field-label" htmlFor="tool-shape">{t("tools.form_api_shape")}</label>
          <input id="tool-shape" className="input mt-1" value={apiShape} onChange={(e) => setApiShape(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor="tool-desc">{t("tools.form_description")}</label>
        <input id="tool-desc" className="input mt-1" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={400} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="tool-path">{t("tools.form_config_path")}</label>
          <input id="tool-path" className="input mt-1 font-mono text-[12px]" value={configPath} onChange={(e) => setConfigPath(e.target.value)} placeholder="~/.tool/config.json" />
        </div>
        <div>
          <label className="field-label" htmlFor="tool-format">{t("tools.form_format")}</label>
          <select id="tool-format" className="select mt-1" value={configFormat} onChange={(e) => setConfigFormat(e.target.value)}>
            <option value="env">env</option>
            <option value="json">json</option>
            <option value="toml">toml</option>
            <option value="yaml">yaml</option>
            <option value="ui">ui</option>
          </select>
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor="tool-docs">{t("tools.form_docs_url")}</label>
        <input id="tool-docs" className="input mt-1" value={docsUrl} onChange={(e) => setDocsUrl(e.target.value)} placeholder="https://" />
      </div>
      <div>
        <label className="field-label" htmlFor="tool-snippet">{t("tools.form_snippet")}</label>
        <textarea id="tool-snippet" className="textarea mt-1 font-mono text-[12px]" rows={8} value={snippet} onChange={(e) => setSnippet(e.target.value)} required />
        <p className="field-hint">Use {"{{BASE_URL}}"}, {"{{API_KEY}}"}, and {"{{MODEL}}"} as placeholders.</p>
      </div>
      {error && <p role="alert" className="text-[12px] text-danger-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={close}>{t("tools.cancel")}</button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving" : t("tools.save_tool")}</button>
      </div>
    </form>
  );
}

export function ToolsManager({
  catalog,
  custom,
  initialBaseUrl,
  initialModel,
}: {
  catalog: CatalogTool[];
  custom: CustomTool[];
  initialBaseUrl: string;
  initialModel: string;
}) {
 const { t } = useLocale();
  const router = useRouter();
  const [baseUrl, setBaseUrl] = useState(initialBaseUrl);
  const [model, setModel] = useState(initialModel);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return catalog;
    return catalog.filter((tool) =>
      [tool.name, tool.description, tool.apiShape, tool.configPath].join(" ").toLowerCase().includes(needle)
    );
  }, [catalog, query]);

  function snippetFor(tool: CatalogTool): string {
    return tool.rendered.split("{{BASE_URL}}").join(baseUrl).split("{{MODEL}}").join(model);
  }

  async function removeCustom(tool: CustomTool) {
    if (!window.confirm(`Delete custom tool ${tool.name}?`)) return;
    const res = await send(`/api/admin/tools/${tool.id}`, "DELETE");
    if (!res.ok) setNotice(res.error || "Delete failed.");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <section className="card p-4" aria-labelledby="tool-target">
        <h2 id="tool-target" className="text-[13px] font-semibold text-ink-900">Point a CLI at this gateway</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="tool-base">Gateway base URL</label>
            <input id="tool-base" className="input mt-1 font-mono text-[12px]" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://gateway.example.com" />
          </div>
          <div>
            <label className="field-label" htmlFor="tool-model">Model id</label>
            <input id="tool-model" className="input mt-1 font-mono text-[12px]" value={model} onChange={(e) => setModel(e.target.value)} placeholder="gpt-4o-mini" />
          </div>
        </div>
        <p className="field-hint">
          Snippets keep a <code className="font-mono">$BEXXGATE_API_KEY</code> placeholder. Paste your own key when you run them; it is never shown by the server.
        </p>
      </section>

      {notice && <p role="status" className="rounded-md border border-line-subtle bg-surface-card px-3 py-2 text-[12px] text-ink-700 shadow-e1">{notice}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          className="input w-full max-w-xs text-[12px]"
          placeholder="Filter tools"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Filter tools"
        />
        <Dialog
          trigger={<><Icon name="plus" size={14} /> Custom tool</>}
          triggerClassName="btn btn-secondary btn-sm"
          title={t("tools.add_custom_title")}
          description={t("tools.add_custom_sub")}
        >
          <CustomForm />
        </Dialog>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((tool) => (
          <section key={tool.id} className="card flex flex-col p-4" aria-labelledby={`tool-${tool.id}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 id={`tool-${tool.id}`} className="text-[13.5px] font-semibold text-ink-900">{tool.name}</h2>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-500">{tool.description}</p>
              </div>
              <span className="badge badge-brand shrink-0">{tool.apiShape}</span>
            </div>
            <p className="mt-2 text-[11px] text-ink-500">
              <span className="text-ink-400">Config:</span>{" "}
              <code className="break-all font-mono text-[10.5px] text-ink-700">{tool.configPath}</code>
              <span className="ml-2 text-ink-400">{tool.configFormat}</span>
            </p>
            <pre className="mt-2 max-h-52 flex-1 overflow-auto whitespace-pre-wrap rounded-md border border-line-subtle bg-surface-inset p-2.5 font-mono text-[10.5px] leading-relaxed text-ink-700">
              {snippetFor(tool)}
            </pre>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <CopyButton value={snippetFor(tool)} label="Copy snippet" />
              {tool.docsUrl && (
                <a href={tool.docsUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                  <Icon name="external-link" size={13} /> Docs
                </a>
              )}
            </div>
            {tool.notes.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-line-subtle pt-2 text-[10.5px] leading-relaxed text-ink-500">
                {tool.notes.map((note) => (
                  <li key={note} className="flex gap-1.5">
                    <Icon name="info" size={11} className="mt-0.5 shrink-0 text-ink-400" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="card grid place-items-center border-dashed px-4 py-12 text-center">
          <Icon name="terminal" size={22} className="text-ink-300" />
          <p className="mt-2 text-[13px] font-medium text-ink-800">No tool matches</p>
          <p className="mt-1 text-[12px] text-ink-500">Clear the filter to see the built-in catalog.</p>
        </div>
      )}

      <section className="card overflow-hidden" aria-labelledby="custom-tools">
        <div className="border-b border-line-subtle px-4 py-3">
          <h2 id="custom-tools" className="text-[13px] font-semibold text-ink-900">Custom tools</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-500">Recipes stored in this instance.</p>
        </div>
        {custom.length === 0 ? (
          <p className="px-4 py-6 text-[12px] text-ink-500">No custom tool yet.</p>
        ) : (
          <ul className="divide-y divide-[color:var(--line-subtle)]">
            {custom.map((tool) => (
              <li key={tool.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-medium text-ink-900">{tool.name}</p>
                  <p className="truncate text-[11px] text-ink-500">{tool.description || tool.configPath}</p>
                </div>
                <CopyButton value={tool.snippet} label="Copy" />
                <button type="button" className="btn btn-ghost btn-sm text-danger-600" onClick={() => removeCustom(tool)} aria-label={`Delete ${tool.name}`}>
                  <Icon name="trash-2" size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
