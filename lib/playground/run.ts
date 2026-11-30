import crypto from "crypto";
import { BexxState, TesterRun } from "../types";
import { executeChat } from "../gateway/execute";
import { GatewayHttpError } from "../gateway/types";
import { ChatBody } from "../translate/chat-out";
import { updateState } from "../store/store";
import { loggerFor } from "../logger";

const playgroundLog = loggerFor("gateway");

export interface RunRow {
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

export interface RunOptions {
  timeoutMs: number;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  prompt: string;
  apiKeyId?: string;
  signal?: AbortSignal;
}

function extractText(json: any): string {
  const message = json?.choices?.[0]?.message;
  if (!message) return "";
  if (typeof message.content === "string") return message.content;
  if (Array.isArray(message.content)) {
    return message.content
      .map((part: any) => (part && typeof part.text === "string" ? part.text : ""))
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

export async function runOne(state: BexxState, model: string, options: RunOptions): Promise<RunRow> {
  const started = Date.now();
  const messages: any[] = [];
  if (options.systemPrompt && options.systemPrompt.trim()) {
    messages.push({ role: "system", content: options.systemPrompt });
  }
  messages.push({ role: "user", content: options.prompt });
  const body: ChatBody = {
    model,
    messages,
    stream: false,
    temperature: options.temperature,
    max_tokens: options.maxTokens,
  };
  try {
    const exec = await executeChat(state, body, options.timeoutMs, options.signal, {
      apiKeyId: options.apiKeyId,
      systemPrompt: options.systemPrompt,
    });
    const usage = exec.usagePromise ? await exec.usagePromise.catch(() => ({ promptTokens: 0, completionTokens: 0 })) : { promptTokens: 0, completionTokens: 0 };
    return {
      model,
      ok: true,
      status: 200,
      latencyMs: Date.now() - started,
      text: extractText(exec.json),
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      provider: exec.meta.providerName,
      providerId: exec.meta.providerId,
    };
  } catch (err) {
    const status = err instanceof GatewayHttpError ? err.status : 502;
    const message =
      err instanceof GatewayHttpError
        ? err.body?.error?.message || "Gateway error."
        : err instanceof Error
        ? err.message
        : String(err);
    playgroundLog.debug("playground run failed", { model, status, message });
    return {
      model,
      ok: false,
      status,
      latencyMs: Date.now() - started,
      text: "",
      promptTokens: 0,
      completionTokens: 0,
      provider: "",
      providerId: "",
      error: message,
    };
  }
}

export async function runCompare(state: BexxState, models: string[], options: RunOptions): Promise<RunRow[]> {
  const rows: RunRow[] = [];
  for (const model of models) {
    rows.push(await runOne(state, model, options));
  }
  return rows;
}

export async function runLoad(
  state: BexxState,
  model: string,
  options: RunOptions,
  iterations: number,
  concurrency: number
): Promise<RunRow[]> {
  const rows: RunRow[] = [];
  let cursor = 0;
  const worker = async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= iterations) return;
      rows.push(await runOne(state, model, options));
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, iterations) }, worker));
  return rows;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

export function summarize(rows: RunRow[]): Record<string, unknown> {
  const ok = rows.filter((r) => r.ok);
  const latencies = rows.map((r) => r.latencyMs);
  return {
    total: rows.length,
    ok: ok.length,
    failed: rows.length - ok.length,
    successRate: rows.length === 0 ? 0 : Math.round((ok.length / rows.length) * 1000) / 10,
    avgLatencyMs: rows.length === 0 ? 0 : Math.round(latencies.reduce((a, b) => a + b, 0) / rows.length),
    p50LatencyMs: percentile(latencies, 50),
    p95LatencyMs: percentile(latencies, 95),
    promptTokens: rows.reduce((a, r) => a + r.promptTokens, 0),
    completionTokens: rows.reduce((a, r) => a + r.completionTokens, 0),
  };
}

export async function saveTesterRun(
  kind: TesterRun["kind"],
  rows: RunRow[],
  summary: Record<string, unknown>
): Promise<TesterRun> {
  const run: TesterRun = {
    id: crypto.randomUUID(),
    kind,
    createdAt: Date.now(),
    summary,
    rows: rows as unknown as Array<Record<string, unknown>>,
  };
  await updateState((s) => {
    s.testerRuns.unshift(run);
    s.testerRuns = s.testerRuns.slice(0, 20);
  });
  return run;
}
