import net from "net";
import tls from "tls";
import { BexxState, ProxyEntry, ProxyPool } from "../types";
import { decryptSecret } from "../encrypt";
import { loggerFor } from "../logger";

const proxyLog = loggerFor("proxy");
const COOLDOWN_MS = 60_000;
const cursors = new Map<string, number>();

export class ProxyError extends Error {
  code: string;
  constructor(message: string, code = "proxy_error") {
    super(message);
    this.name = "ProxyError";
    this.code = code;
  }
}

export interface ProxyCredentials {
  username: string;
  password: string;
}

export function proxyCredentials(entry: ProxyEntry): ProxyCredentials | null {
  if (!entry.usernameEnc) return null;
  const read = (value: string | undefined): string => {
    if (!value) return "";
    try {
      return decryptSecret(value);
    } catch {
      return value;
    }
  };
  return { username: read(entry.usernameEnc), password: read(entry.passwordEnc) };
}

export function basicAuth(entry: ProxyEntry): string | null {
  const creds = proxyCredentials(entry);
  if (!creds) return null;
  return "Basic " + Buffer.from(`${creds.username}:${creds.password}`).toString("base64");
}

function socketError(socket: net.Socket, timeoutMs: number, label: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      socket.destroy();
      reject(new ProxyError(`${label} timed out after ${timeoutMs}ms`, "proxy_timeout"));
    }, timeoutMs);
    const onError = (err: Error) => {
      cleanup();
      reject(new ProxyError(`${label} failed: ${err.message}`, "proxy_connect_failed"));
    };
    const onClose = () => {
      cleanup();
      reject(new ProxyError(`${label} closed before it was ready`, "proxy_closed"));
    };
    const cleanup = () => {
      clearTimeout(timer);
      socket.off("error", onError);
      socket.off("close", onClose);
    };
    socket.once("error", onError);
    socket.once("close", onClose);
    socket.once(label === "tls" ? "secureConnect" : "connect", () => {
      cleanup();
      resolve();
    });
  });
}

function readBytes(socket: net.Socket, count: number, timeoutMs: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let buffer = Buffer.alloc(0);
    const timer = setTimeout(() => {
      cleanup();
      reject(new ProxyError("proxy handshake timed out", "proxy_timeout"));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    };
    const onError = (err: Error) => {
      cleanup();
      reject(new ProxyError(`proxy handshake failed: ${err.message}`, "proxy_handshake"));
    };
    const onClose = () => {
      cleanup();
      reject(new ProxyError("proxy closed during handshake", "proxy_closed"));
    };
    const onData = (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.length >= count) {
        cleanup();
        socket.pause();
        if (buffer.length > count) socket.unshift(buffer.subarray(count));
        resolve(buffer.subarray(0, count));
      }
    };
    socket.on("data", onData);
    socket.once("error", onError);
    socket.once("close", onClose);
    socket.resume();
  });
}

function readUntil(socket: net.Socket, delimiter: string, timeoutMs: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let buffer = Buffer.alloc(0);
    const needle = Buffer.from(delimiter, "latin1");
    const timer = setTimeout(() => {
      cleanup();
      reject(new ProxyError("proxy handshake timed out", "proxy_timeout"));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    };
    const onError = (err: Error) => {
      cleanup();
      reject(new ProxyError(`proxy handshake failed: ${err.message}`, "proxy_handshake"));
    };
    const onClose = () => {
      cleanup();
      reject(new ProxyError("proxy closed during handshake", "proxy_closed"));
    };
    const onData = (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      const idx = buffer.indexOf(needle);
      if (idx !== -1) {
        cleanup();
        socket.pause();
        const end = idx + needle.length;
        if (buffer.length > end) socket.unshift(buffer.subarray(end));
        resolve(buffer.subarray(0, end));
      }
    };
    socket.on("data", onData);
    socket.once("error", onError);
    socket.once("close", onClose);
    socket.resume();
  });
}

function connectRaw(entry: ProxyEntry, timeoutMs: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket =
      entry.protocol === "https"
        ? tls.connect({ host: entry.host, port: entry.port, servername: entry.host, rejectUnauthorized: true })
        : net.connect({ host: entry.host, port: entry.port });
    socketError(socket, timeoutMs, entry.protocol === "https" ? "tls" : "connect")
      .then(() => resolve(socket))
      .catch((err) => {
        socket.destroy();
        reject(err);
      });
  });
}

export async function openConnectTunnel(
  entry: ProxyEntry,
  host: string,
  port: number,
  timeoutMs = 15000
): Promise<net.Socket> {
  const socket = await connectRaw(entry, timeoutMs);
  const auth = basicAuth(entry);
  const lines = [`CONNECT ${host}:${port} HTTP/1.1`, `Host: ${host}:${port}`, "Proxy-Connection: keep-alive"];
  if (auth) lines.push(`Proxy-Authorization: ${auth}`);
  socket.write(lines.join("\r\n") + "\r\n\r\n");
  const head = await readUntil(socket, "\r\n\r\n", timeoutMs);
  const firstLine = head.toString("latin1").split("\r\n")[0] || "";
  const status = Number(firstLine.split(" ")[1] || 0);
  if (status < 200 || status >= 300) {
    socket.destroy();
    throw new ProxyError(`proxy CONNECT returned ${firstLine || "no status line"}`, "proxy_connect_rejected");
  }
  return socket;
}

export async function socks5Connect(
  entry: ProxyEntry,
  host: string,
  port: number,
  timeoutMs = 15000
): Promise<net.Socket> {
  const socket = await connectRaw(entry, timeoutMs);
  const creds = proxyCredentials(entry);
  const methods = creds ? [0x00, 0x02] : [0x00];
  socket.write(Buffer.from([0x05, methods.length, ...methods]));
  const greeting = await readBytes(socket, 2, timeoutMs);
  if (greeting[0] !== 0x05) {
    socket.destroy();
    throw new ProxyError("proxy is not a SOCKS5 server", "socks_bad_version");
  }
  const method = greeting[1];
  if (method === 0x02) {
    if (!creds) {
      socket.destroy();
      throw new ProxyError("proxy requires username and password", "socks_auth_required");
    }
    const u = Buffer.from(creds.username, "utf8");
    const p = Buffer.from(creds.password, "utf8");
    socket.write(Buffer.concat([Buffer.from([0x01, u.length]), u, Buffer.from([p.length]), p]));
    const authReply = await readBytes(socket, 2, timeoutMs);
    if (authReply[1] !== 0x00) {
      socket.destroy();
      throw new ProxyError("SOCKS5 authentication was rejected", "socks_auth_failed");
    }
  } else if (method !== 0x00) {
    socket.destroy();
    throw new ProxyError("proxy offered no supported SOCKS5 auth method", "socks_no_method");
  }

  const isIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
  const address = isIpv4
    ? Buffer.from([0x01, ...host.split(".").map((part) => Number(part) & 0xff)])
    : Buffer.concat([Buffer.from([0x03, host.length]), Buffer.from(host, "utf8")]);
  const request = Buffer.concat([
    Buffer.from([0x05, 0x01, 0x00]),
    address,
    Buffer.from([(port >> 8) & 0xff, port & 0xff]),
  ]);
  socket.write(request);
  const reply = await readBytes(socket, 4, timeoutMs);
  if (reply[0] !== 0x05 || reply[1] !== 0x00) {
    socket.destroy();
    throw new ProxyError(`SOCKS5 connect failed with code ${reply[1]}`, "socks_connect_failed");
  }
  const atyp = reply[3];
  if (atyp === 0x01) await readBytes(socket, 4 + 2, timeoutMs);
  else if (atyp === 0x03) {
    const len = (await readBytes(socket, 1, timeoutMs))[0];
    await readBytes(socket, len + 2, timeoutMs);
  } else if (atyp === 0x04) await readBytes(socket, 16 + 2, timeoutMs);
  else {
    socket.destroy();
    throw new ProxyError("SOCKS5 returned an unknown address type", "socks_bad_address");
  }
  return socket;
}

export async function openTunnel(
  entry: ProxyEntry,
  host: string,
  port: number,
  timeoutMs = 15000
): Promise<net.Socket> {
  if (entry.protocol === "socks5") return socks5Connect(entry, host, port, timeoutMs);
  return openConnectTunnel(entry, host, port, timeoutMs);
}

export async function wrapTls(socket: net.Socket, host: string, timeoutMs = 15000): Promise<tls.TLSSocket> {
  const secure = tls.connect({ socket, servername: host, rejectUnauthorized: true });
  await socketError(secure, timeoutMs, "tls");
  return secure;
}

function isUsable(entry: ProxyEntry, now: number): boolean {
  return entry.enabled && entry.cooldownUntil <= now;
}

function hashKey(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) >>> 0;
  return h;
}

export function pickProxy(state: BexxState, poolId: string, stickyKey = ""): ProxyEntry | null {
  const pool = state.proxyPools.find((p) => p.id === poolId);
  if (!pool || !pool.enabled) return null;
  const now = Date.now();
  const usable = state.proxies.filter((p) => p.poolId === poolId && isUsable(p, now));
  if (usable.length === 0) return null;
  const strategy = pool.strategy;
  if (strategy === "random") {
    return usable[Math.floor(Math.random() * usable.length)];
  }
  if (strategy === "least-latency") {
    const scored = [...usable].sort((a, b) => {
      const av = typeof a.lastLatencyMs === "number" ? a.lastLatencyMs : Number.MAX_SAFE_INTEGER;
      const bv = typeof b.lastLatencyMs === "number" ? b.lastLatencyMs : Number.MAX_SAFE_INTEGER;
      return av - bv || a.requests - b.requests;
    });
    return scored[0];
  }
  if (strategy === "sticky") {
    const key = stickyKey || pool.id;
    return usable[hashKey(key) % usable.length];
  }
  const cursor = cursors.get(pool.id) || pool.cursor || 0;
  const chosen = usable[cursor % usable.length];
  cursors.set(pool.id, (cursor + 1) % Math.max(1, usable.length));
  return chosen;
}

interface ScopeChoice {
  mode: "inherit" | "pool" | "direct";
  poolId?: string;
}

function scopeChoice(
  owner: { proxyMode?: "inherit" | "pool" | "direct"; proxyPoolId?: string } | undefined
): ScopeChoice | null {
  if (!owner || !owner.proxyMode || owner.proxyMode === "inherit") return null;
  if (owner.proxyMode === "direct") return { mode: "direct" };
  return { mode: "pool", poolId: owner.proxyPoolId };
}

export function resolveProxyPoolId(
  state: BexxState,
  ctx: { providerId?: string; apiKeyId?: string }
): { poolId: string | null; source: string } {
  const key = ctx.apiKeyId ? state.apiKeys.find((k) => k.id === ctx.apiKeyId) : undefined;
  const keyChoice = scopeChoice(key);
  if (keyChoice) return { poolId: keyChoice.mode === "direct" ? null : keyChoice.poolId || null, source: "key" };

  const provider = ctx.providerId ? state.providers.find((p) => p.id === ctx.providerId) : undefined;
  const providerChoice = scopeChoice(provider);
  if (providerChoice) {
    return { poolId: providerChoice.mode === "direct" ? null : providerChoice.poolId || null, source: "provider" };
  }

  const globalAssignment = state.proxyAssignments.find((a) => a.scope === "global");
  if (globalAssignment) {
    return {
      poolId: globalAssignment.mode === "direct" ? null : globalAssignment.poolId,
      source: "global",
    };
  }
  return { poolId: null, source: "none" };
}

export function resolveProxy(
  state: BexxState,
  ctx: { providerId?: string; apiKeyId?: string }
): ProxyEntry | null {
  const { poolId, source } = resolveProxyPoolId(state, ctx);
  if (!poolId) return null;
  const stickyKey = ctx.apiKeyId || ctx.providerId || "";
  const entry = pickProxy(state, poolId, stickyKey);
  if (!entry) {
    proxyLog.warn("proxy pool has no usable entry", { poolId, source });
    return null;
  }
  return entry;
}

export async function markProxyResult(
  proxyId: string,
  ok: boolean,
  latencyMs: number,
  extra?: { exitIp?: string; error?: string }
): Promise<void> {
  try {
    const { updateState } = await import("../store/store");
    await updateState((state) => {
      const entry = state.proxies.find((p) => p.id === proxyId);
      if (!entry) return;
      entry.requests += 1;
      if (ok) {
        entry.success += 1;
        entry.consecutiveFailures = 0;
        entry.cooldownUntil = 0;
      } else {
        entry.failed += 1;
        entry.consecutiveFailures = (entry.consecutiveFailures || 0) + 1;
        if (entry.consecutiveFailures >= 3) entry.cooldownUntil = Date.now() + COOLDOWN_MS;
      }
      entry.lastUsedAt = Date.now();
      entry.lastLatencyMs = latencyMs;
      entry.lastCheckedAt = Date.now();
      entry.lastOk = ok;
      entry.lastError = ok ? undefined : extra?.error;
      if (extra?.exitIp) entry.lastExitIp = extra.exitIp;
    });
  } catch {
    proxyLog.warn("failed to persist proxy statistics", { proxyId });
  }
}

export function poolById(state: BexxState, id: string): ProxyPool | undefined {
  return state.proxyPools.find((p) => p.id === id);
}
