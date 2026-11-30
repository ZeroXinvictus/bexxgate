import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { httpRequest } from "@/lib/net/http";
import { serializeProxyEntry } from "@/lib/api/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const entry = state.proxies.find((p) => p.id === params.id);
    if (!entry) return badRequest("Proxy not found.", "not_found");

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const probeUrl =
      typeof body?.url === "string" && /^https?:\/\/[^\s]+$/i.test(body.url)
        ? body.url
        : "https://api.ipify.org?format=json";
    const timeoutMs = Math.min(Math.max(Number(body?.timeoutMs) || 15000, 3000), 60000);
    const started = Date.now();

    let okFlag = false;
    let status = 0;
    let message = "";
    let exitIp: string | undefined;
    try {
      const res = await httpRequest(probeUrl, { method: "GET", timeoutMs, proxy: entry });
      status = res.status;
      const text = (await res.text()).slice(0, 2000);
      okFlag = res.ok;
      message = res.ok ? `Probe succeeded with HTTP ${res.status}.` : `Probe returned HTTP ${res.status}: ${text.slice(0, 200)}`;
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed.ip === "string") exitIp = parsed.ip;
      } catch {
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(text.trim())) exitIp = text.trim();
      }
    } catch (err: any) {
      message = String(err?.message || err);
    }
    const latencyMs = Date.now() - started;

    await updateState((s) => {
      const row = s.proxies.find((p) => p.id === params.id);
      if (!row) return;
      row.lastCheckedAt = Date.now();
      row.lastLatencyMs = latencyMs;
      row.lastOk = okFlag;
      row.lastError = okFlag ? undefined : message.slice(0, 300);
      if (exitIp) row.lastExitIp = exitIp;
      if (okFlag) row.cooldownUntil = 0;
    });

    const fresh = (await loadState()).proxies.find((p) => p.id === params.id)!;
    return ok({
      result: { ok: okFlag, status, latencyMs, exitIp: exitIp || null, message, probeUrl },
      proxy: serializeProxyEntry(fresh),
    });
  } catch (err) {
    return adminError(err);
  }
}
