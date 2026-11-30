"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { useLocale } from "@/components/i18n/LocaleProvider";

interface Message {
  role: "user" | "assistant";
  content: string;
}

export function PlaygroundChat({ models }: { models: string[] }) {
 const { t } = useLocale();
  const [model, setModel] = useState(models[0] || "");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [meta, setMeta] = useState<{ provider?: string; latency?: number; status: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streaming]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  async function send() {
    const text = input.trim();
    if (!text || streaming || !model) return;

    const history: Message[] = [...messages, { role: "user", content: text }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setError(null);
    setStreaming(true);
    setMeta({ status: "connecting" });

    const controller = new AbortController();
    abortRef.current = controller;
    const started = performance.now();

    try {
      const res = await fetch("/api/admin/playground", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model,
          stream: true,
          messages: history.map((m) => ({ role: m.role, content: m.content })),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(json?.error?.message || `Request failed with HTTP ${res.status}.`);
        setMessages(history);
        setMeta({ status: "failed" });
        return;
      }

      setMeta({ provider: res.headers.get("x-bexxgate-provider") || undefined, status: "streaming" });

      const reader = res.body?.getReader();
      if (!reader) {
        setError("The response had no body stream.");
        return;
      }
      const decoder = new TextDecoder();
      let buffer = "";
      let assistant = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf("\n\n")) !== -1) {
          const block = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          const dataLine = block
            .split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trim())
            .join("");
          if (!dataLine) continue;
          if (dataLine === "[DONE]") continue;
          try {
            const chunk = JSON.parse(dataLine);
            const delta = chunk?.choices?.[0]?.delta;
            if (typeof delta?.content === "string") {
              assistant += delta.content;
              setMessages([...history, { role: "assistant", content: assistant }]);
            }
            if (delta?.tool_calls) {
              const note = "\n[tool call requested]";
              if (!assistant.endsWith(note)) {
                assistant += note;
                setMessages([...history, { role: "assistant", content: assistant }]);
              }
            }
            if (chunk?.error?.message) {
              setError(chunk.error.message);
            }
          } catch {
            continue;
          }
        }
      }

      setMeta({ status: "done", latency: Math.round(performance.now() - started) });
    } catch (err: any) {
      if (err?.name === "AbortError") {
        setMeta({ status: "stopped" });
      } else {
        setError("The request was interrupted before an answer arrived.");
        setMeta({ status: "failed" });
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  function clear() {
    setMessages([]);
    setError(null);
    setMeta(null);
    inputRef.current?.focus();
  }

  const canSend = input.trim().length > 0 && !streaming && Boolean(model);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
      <section className="card flex min-h-[520px] flex-col overflow-hidden" aria-labelledby="playground-title">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-4 py-3">
          <div>
            <h2 id="playground-title" className="text-[13px] font-semibold text-ink-900">
              Chat
            </h2>
            <p className="text-[11px] text-ink-500">
              The request goes through the real router and writes a log row.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className="badge badge-neutral font-mono text-[10.5px]"
              aria-live="polite"
            >
              {streaming ? t("playground.streaming") : meta?.status || t("playground.idle_status", { default: "idle" })}
            </span>
            {streaming && (
              <button type="button" onClick={stop} className="btn btn-secondary btn-sm">
                <Icon name="circle-pause" size={13} />
                Stop
              </button>
            )}
            <button type="button" onClick={clear} className="btn btn-ghost btn-sm" disabled={streaming || messages.length === 0}>
              Clear
            </button>
          </div>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4" aria-live="off">
          {messages.length === 0 ? (
            <div className="grid h-full min-h-[300px] place-items-center text-center">
              <div>
                <span className="mx-auto grid h-10 w-10 place-items-center rounded-md" style={{ background: "var(--brand-50)", color: "var(--brand-700)" }}>
                  <Icon name="terminal" size={18} />
                </span>
                <p className="mt-3 text-[13px] font-medium text-ink-800">Send a first message</p>
                <p className="mx-auto mt-1 max-w-[42ch] text-[11.5px] leading-relaxed text-ink-500">
                  Pick a model in the Model panel, type below, and press Ctrl+Enter. The reply streams
                  in as it arrives from the provider.
                </p>
              </div>
            </div>
          ) : (
            <ol className="space-y-4">
              {messages.map((m, i) => (
                <li key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                  <div
                    className={[
                      "max-w-[86%] rounded-lg px-3 py-2 text-[13px] leading-relaxed",
                      m.role === "user"
                        ? "border border-brand-200 bg-brand-50 text-ink-900"
                        : "border border-line-subtle bg-surface-card text-ink-800 shadow-e1",
                    ].join(" ")}
                  >
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                      {m.role === "user" ? "You" : "Assistant"}
                    </p>
                    <p className="whitespace-pre-wrap break-words">{m.content || (streaming ? "..." : "")}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {error && (
          <div className="border-t px-4 py-2.5" style={{ borderColor: "#f2c8c3", background: "var(--danger-50)" }} role="alert">
            <p className="flex items-start gap-2 text-[11.5px] leading-relaxed" style={{ color: "var(--danger-700)" }}>
              <Icon name="circle-exclamation-point" size={13} className="mt-0.5 shrink-0" />
              {error}
            </p>
          </div>
        )}

        <div className="border-t border-line-subtle p-3">
          <label htmlFor="playground-input" className="sr-only">
            Message
          </label>
          <textarea
            id="playground-input"
            ref={inputRef}
            className="textarea min-h-[76px] text-[13px]"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Ask the model something. Ctrl+Enter sends."
            disabled={streaming}
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-[10.5px] text-ink-400">
              {model ? `${t("playground.model")}: ${model}` : t("playground.pick_model_first", { default: "Pick a model first" })}
            </p>
            <button type="button" onClick={send} className="btn btn-primary btn-sm" disabled={!canSend}>
              {streaming ? <Icon name="loader-circle" size={14} className="animate-spin" /> : <Icon name="send" size={13} />}
              Send
            </button>
          </div>
        </div>
      </section>

      <aside className="space-y-3">
        <div className="card p-4">
          <label htmlFor="playground-model" className="field-label">
            Model
          </label>
          <select id="playground-model" className="select" value={model} onChange={(e) => setModel(e.target.value)} disabled={streaming}>
            {models.length === 0 && <option value="">No model configured</option>}
            {models.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <p className="field-hint">Combos first, then provider models that are not mapped.</p>
        </div>

        <div className="card p-4">
          <h2 className="text-[12px] font-semibold text-ink-900">Last attempt</h2>
          <dl className="mt-2 space-y-1.5 text-[11.5px]">
            <div className="flex justify-between gap-2">
              <dt className="text-ink-500">Provider</dt>
              <dd className="font-mono text-ink-800">{meta?.provider || "-"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-500">Latency</dt>
              <dd className="font-mono text-ink-800">{meta?.latency ? `${meta.latency} ms` : "-"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-500">State</dt>
              <dd className="font-mono text-ink-800">{meta?.status || "idle"}</dd>
            </div>
          </dl>
          <p className="mt-3 border-t border-line-subtle pt-2 text-[10.5px] leading-relaxed text-ink-500">
            Opens no rate limit counters because it is not a client key. The row is logged with
            client address &quot;playground&quot;.
          </p>
        </div>
      </aside>
    </div>
  );
}
