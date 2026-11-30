import { loadState } from "@/lib/store/store";
import { jsonResponse } from "@/lib/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  let storeOk = true;
  let counts = { providers: 0, combos: 0, keys: 0, logs: 0 };
  try {
    const state = await loadState();
    counts = {
      providers: state.providers.length,
      combos: state.modelMap.length,
      keys: state.apiKeys.length,
      logs: state.logs.length,
    };
  } catch {
    storeOk = false;
  }
  return jsonResponse(
    {
      status: storeOk ? "ok" : "degraded",
      service: "bexxgate",
      version: "1.0.0",
      uptimeSeconds: Math.round(process.uptime()),
      storage: storeOk ? "ready" : "unavailable",
      counts,
      checks: { store: storeOk, runtime: `node ${process.version}` },
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - started,
    },
    storeOk ? 200 : 503
  );
}
