import { BexxState, LogEntry } from "./types";

export interface Bucket {
  ts: number;
  label: string;
  requests: number;
  errors: number;
  avgLatency: number;
  tokens: number;
}

export interface StatsSummary {
  windowHours: number;
  totalRequests: number;
  totalErrors: number;
  errorRate: number;
  avgLatency: number;
  p50Latency: number;
  p95Latency: number;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  totalCost: number;
  streamRequests: number;
  fallbackRequests: number;
  buckets: Bucket[];
  topModels: Array<{ model: string; requests: number; tokens: number; cost: number; errorRate: number }>;
  providerBreakdown: Array<{ providerId: string; providerName: string; requests: number; errors: number; avgLatency: number; cost: number }>;
  statusBands: Array<{ band: string; count: number }>;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

export function computeStats(state: BexxState, hours = 24): StatsSummary {
  const cutoff = Date.now() - hours * 3600_000;
  const logs = state.logs.filter((l) => l.ts >= cutoff);
  const now = Date.now();
  const bucketMs = hours <= 6 ? 15 * 60_000 : hours <= 48 ? 60 * 60_000 : 6 * 60 * 60_000;
  const bucketCount = Math.ceil((hours * 3600_000) / bucketMs);

  const buckets: Bucket[] = [];
  for (let i = bucketCount - 1; i >= 0; i--) {
    const start = now - i * bucketMs;
    buckets.push({
      ts: start,
      label: new Date(start).toISOString(),
      requests: 0,
      errors: 0,
      avgLatency: 0,
      tokens: 0,
    });
  }

  const latencies: number[] = [];
  let totalTokens = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let totalCost = 0;
  let totalErrors = 0;
  let streamRequests = 0;
  let fallbackRequests = 0;

  const modelMap = new Map<string, { requests: number; tokens: number; cost: number; errors: number }>();
  const providerMap = new Map<string, { providerName: string; requests: number; errors: number; latencySum: number; cost: number }>();

  const bandDefs = [
    { band: "2xx", test: (s: number) => s >= 200 && s < 300 },
    { band: "4xx", test: (s: number) => s >= 400 && s < 500 },
    { band: "5xx", test: (s: number) => s >= 500 },
  ];
  const statusBands = bandDefs.map((b) => ({
    band: b.band,
    count: logs.filter((l) => b.test(l.status)).length,
  }));

  for (const log of logs) {
    const bIdx = Math.min(
      buckets.length - 1,
      Math.max(0, Math.floor((log.ts - (now - (buckets.length - 1) * bucketMs)) / bucketMs))
    );
    if (buckets[bIdx]) {
      buckets[bIdx].requests += 1;
      if (log.status >= 400) buckets[bIdx].errors += 1;
      buckets[bIdx].tokens += log.promptTokens + log.completionTokens;
    }
    latencies.push(log.latencyMs);
    totalTokens += log.promptTokens + log.completionTokens;
    promptTokens += log.promptTokens;
    completionTokens += log.completionTokens;
    totalCost += log.costUsd;
    if (log.status >= 400) totalErrors += 1;
    if (log.stream) streamRequests += 1;
    if (log.fallbacks > 0) fallbackRequests += 1;

    const modelKey = log.virtualModel || log.model;
    const m = modelMap.get(modelKey) || { requests: 0, tokens: 0, cost: 0, errors: 0 };
    m.requests += 1;
    m.tokens += log.promptTokens + log.completionTokens;
    m.cost += log.costUsd;
    if (log.status >= 400) m.errors += 1;
    modelMap.set(modelKey, m);

    if (log.providerId) {
      const p = providerMap.get(log.providerId) || {
        providerName: log.providerName,
        requests: 0,
        errors: 0,
        latencySum: 0,
        cost: 0,
      };
      p.requests += 1;
      if (log.status >= 400) p.errors += 1;
      p.latencySum += log.latencyMs;
      p.cost += log.costUsd;
      providerMap.set(log.providerId, p);
    }
  }

  for (const b of buckets) {
    const inBucket = logs.filter(
      (l) => l.ts >= b.ts && l.ts < b.ts + bucketMs
    );
    if (inBucket.length > 0) {
      b.avgLatency = Math.round(inBucket.reduce((a, l) => a + l.latencyMs, 0) / inBucket.length);
    }
  }

  const sorted = [...latencies].sort((a, b) => a - b);
  const totalRequests = logs.length;

  return {
    windowHours: hours,
    totalRequests,
    totalErrors,
    errorRate: totalRequests === 0 ? 0 : Number(((totalErrors / totalRequests) * 100).toFixed(2)),
    avgLatency: totalRequests === 0 ? 0 : Math.round(latencies.reduce((a, b) => a + b, 0) / totalRequests),
    p50Latency: percentile(sorted, 50),
    p95Latency: percentile(sorted, 95),
    totalTokens,
    promptTokens,
    completionTokens,
    totalCost: Number(totalCost.toFixed(6)),
    streamRequests,
    fallbackRequests,
    buckets,
    topModels: [...modelMap.entries()]
      .map(([model, v]) => ({
        model,
        requests: v.requests,
        tokens: v.tokens,
        cost: Number(v.cost.toFixed(6)),
        errorRate: v.requests === 0 ? 0 : Number(((v.errors / v.requests) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 6),
    providerBreakdown: [...providerMap.entries()]
      .map(([providerId, v]) => ({
        providerId,
        providerName: v.providerName,
        requests: v.requests,
        errors: v.errors,
        avgLatency: v.requests === 0 ? 0 : Math.round(v.latencySum / v.requests),
        cost: Number(v.cost.toFixed(6)),
      }))
      .sort((a, b) => b.requests - a.requests),
    statusBands,
  };
}

export function filterLogs(
  logs: LogEntry[],
  filters: {
    limit?: number;
    offset?: number;
    model?: string;
    providerId?: string;
    status?: string;
    q?: string;
    since?: number;
    apiKeyId?: string;
  }
): { data: LogEntry[]; total: number } {
  let out = logs;
  if (filters.model) out = out.filter((l) => l.model === filters.model || l.virtualModel === filters.model);
  if (filters.providerId) out = out.filter((l) => l.providerId === filters.providerId);
  if (filters.apiKeyId) out = out.filter((l) => l.apiKeyId === filters.apiKeyId);
  if (filters.status === "error") out = out.filter((l) => l.status >= 400);
  if (filters.status === "ok") out = out.filter((l) => l.status < 400);
  if (filters.status === "stream") out = out.filter((l) => l.stream);
  if (filters.since) out = out.filter((l) => l.ts >= filters.since!);
  if (filters.q) {
    const q = filters.q.toLowerCase();
    out = out.filter(
      (l) =>
        l.model.toLowerCase().includes(q) ||
        (l.virtualModel || "").toLowerCase().includes(q) ||
        l.providerName.toLowerCase().includes(q) ||
        (l.error || "").toLowerCase().includes(q) ||
        l.id.toLowerCase().includes(q)
    );
  }
  const total = out.length;
  const sorted = [...out].sort((a, b) => b.ts - a.ts);
  const offset = filters.offset || 0;
  const limit = Math.min(filters.limit || 50, 200);
  return { data: sorted.slice(offset, offset + limit), total };
}
