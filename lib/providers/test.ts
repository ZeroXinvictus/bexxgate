import { ProviderAccount } from "../types";
import { providerEndpoint, providerHeaders, modelsPathFor } from "./endpoints";

export interface TestResult {
  ok: boolean;
  status: number;
  message: string;
  models: string[];
  latencyMs: number;
}

export async function testProvider(
  p: ProviderAccount,
  apiKeyPlain: string,
  timeoutMs = 15000
): Promise<TestResult> {
  const url = providerEndpoint(p, modelsPathFor(p));
  const headers = providerHeaders(p, apiKeyPlain, {
    accept: "application/json",
  });
  const start = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(url, {
      method: "GET",
      headers,
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const bodyText = await res.text();
    let models: string[] = [];
    let parsed: any = null;
    try {
      parsed = JSON.parse(bodyText);
      const raw = parsed?.data || parsed?.models || parsed?.items || [];
      for (const item of raw) {
        if (typeof item === "string") models.push(item);
        else if (item?.id) models.push(item.id);
        else if (item?.name) models.push(item.name);
      }
      if (p.type === "gemini") {
        models = raw
          .filter((x) => x && (x.name || x.id))
          .map((x) => x.name || x.id);
      }
    } catch {
      parsed = null;
    }
    if (res.ok) {
      return {
        ok: true,
        status: res.status,
        message: `Connected. ${models.length} model(s) listed.`,
        models,
        latencyMs: Date.now() - start,
      };
    }
    const snippet = bodyText.slice(0, 300);
    return {
      ok: false,
      status: res.status,
      message: `HTTP ${res.status} from provider: ${snippet}`,
      models: [],
      latencyMs: Date.now() - start,
    };
  } catch (err: any) {
    const msg =
      err?.name === "AbortError"
        ? `Timed out after ${timeoutMs}ms`
        : err?.message || "Network error";
    return {
      ok: false,
      status: 0,
      message: msg,
      models: [],
      latencyMs: Date.now() - start,
    };
  }
}
