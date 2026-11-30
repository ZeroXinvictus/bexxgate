import http from "http";
import https from "https";
import net from "net";
import tls from "tls";
import { Readable } from "stream";
import { ProxyEntry } from "../types";
import { basicAuth, openTunnel, ProxyError, wrapTls } from "./proxy";
import { loggerFor } from "../logger";

const netLog = loggerFor("proxy");

export interface HttpRequestInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string | Buffer | Uint8Array | ReadableStream<Uint8Array> | null;
  signal?: AbortSignal;
  timeoutMs?: number;
  proxy?: ProxyEntry | null;
  redirect?: "follow" | "manual";
  maxRedirects?: number;
}

export interface TimedResponse {
  response: Response;
  latencyMs: number;
  proxyId?: string;
}

function headersToObject(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

async function readResponseBody(res: Response): Promise<Uint8Array> {
  const buffer = await res.arrayBuffer();
  return new Uint8Array(buffer);
}

class BodyMemo {
  private bytes: Uint8Array | null = null;
  constructor(private response: Response) {}
  async bytesValue(): Promise<Uint8Array> {
    if (!this.bytes) this.bytes = await readResponseBody(this.response);
    return this.bytes;
  }
}

function decorate(response: Response): Response {
  if (!response.body) return response;
  const memo = new BodyMemo(response);
  const wrappedText = async (): Promise<string> => {
    const bytes = await memo.bytesValue();
    return new TextDecoder().decode(bytes);
  };
  const wrappedJson = async (): Promise<any> => JSON.parse(await wrappedText());
  try {
    Object.defineProperty(response, "text", { value: wrappedText, configurable: true });
    Object.defineProperty(response, "json", { value: wrappedJson, configurable: true });
  } catch {
    return response;
  }
  return response;
}

function linkAbort(signal: AbortSignal | undefined, onAbort: () => void): () => void {
  if (!signal) return () => undefined;
  if (signal.aborted) {
    onAbort();
    return () => undefined;
  }
  const handler = () => onAbort();
  signal.addEventListener("abort", handler, { once: true });
  return () => signal.removeEventListener("abort", handler);
}

async function directFetch(url: string, init: HttpRequestInit): Promise<Response> {
  const timeoutMs = init.timeoutMs ?? 300000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);
  (timer as any).unref?.();
  const unlink = linkAbort(init.signal, () => controller.abort(init.signal?.reason));
  const res = await fetch(url, {
    method: init.method || "GET",
    headers: init.headers,
    body: init.body as any,
    signal: controller.signal,
    redirect: init.redirect || "manual",
    cache: "no-store",
    duplex: init.body && typeof init.body !== "string" ? "half" : undefined,
  } as RequestInit);
  return decorate(res);
}

function agentForSocket(socket: net.Socket, secure: boolean): http.Agent {
  const agent = secure ? new https.Agent({ keepAlive: false, maxSockets: 1 }) : new http.Agent({ keepAlive: false, maxSockets: 1 });
  (agent as any).createConnection = () => socket;
  return agent;
}

function bodyToRequest(req: http.ClientRequest, body: HttpRequestInit["body"]): void {
  if (body === undefined || body === null) {
    req.end();
    return;
  }
  if (typeof body === "string") {
    req.end(Buffer.from(body, "utf8"));
    return;
  }
  if (body instanceof Uint8Array) {
    req.end(Buffer.from(body));
    return;
  }
  const source = Readable.fromWeb(body as any);
  source.on("error", (err) => req.destroy(err));
  source.pipe(req);
}

function collectHeaders(raw: http.IncomingHttpHeaders): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }
  return headers;
}

function rawRequest(
  url: URL,
  init: HttpRequestInit,
  proxy: ProxyEntry,
  timeoutMs: number
): Promise<Response> {
  return new Promise<Response>((resolve, reject) => {
    let settled = false;
    let req: http.ClientRequest | null = null;
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    (async () => {
      const secureTarget = url.protocol === "https:";
      const targetHost = url.hostname;
      const targetPort = Number(url.port || (secureTarget ? 443 : 80));
      const proxyAuth = basicAuth(proxy);
      let socket: net.Socket;
      let requestPath = `${url.pathname}${url.search}`;
      const hostHeader = url.host;

      if (proxy.protocol === "socks5") {
        socket = await openTunnel(proxy, targetHost, targetPort, timeoutMs);
        if (secureTarget) socket = await wrapTls(socket, targetHost, timeoutMs);
      } else if (secureTarget) {
        const tunnel = await openTunnel(proxy, targetHost, targetPort, timeoutMs);
        socket = await wrapTls(tunnel, targetHost, timeoutMs);
      } else {
        socket = proxy.protocol === "https" ? tls.connect({ host: proxy.host, port: proxy.port, servername: proxy.host }) : net.connect({ host: proxy.host, port: proxy.port });
        await new Promise<void>((done, failed) => {
          const event = proxy.protocol === "https" ? "secureConnect" : "connect";
          const timer = setTimeout(() => failed(new ProxyError("proxy connect timed out", "proxy_timeout")), timeoutMs);
          socket.once(event, () => {
            clearTimeout(timer);
            done();
          });
          socket.once("error", (err) => {
            clearTimeout(timer);
            failed(err);
          });
        });
        requestPath = url.toString();
      }

      if (settled) {
        socket.destroy();
        return;
      }

      const headers: Record<string, string> = {
        host: hostHeader,
        ...(init.headers || {}),
      };
      if (proxy.protocol !== "socks5" && proxyAuth && !secureTarget) {
        headers["proxy-authorization"] = proxyAuth;
      }

      const agent = agentForSocket(socket, secureTarget);
      const options: https.RequestOptions = {
        protocol: secureTarget ? "https:" : "http:",
        hostname: targetHost,
        port: targetPort,
        path: requestPath,
        method: init.method || "GET",
        headers,
        agent,
      };

      const requestFn = secureTarget ? https.request : http.request;
      req = requestFn(options, (res) => {
        if (settled) {
          res.destroy();
          return;
        }
        settled = true;
        const stream = Readable.toWeb(res) as unknown as ReadableStream<Uint8Array>;
        resolve(
          new Response(stream, {
            status: res.statusCode || 0,
            statusText: res.statusMessage || "",
            headers: collectHeaders(res.headers),
          })
        );
      });
      req.setTimeout(timeoutMs, () => {
        req?.destroy(new ProxyError(`request timed out after ${timeoutMs}ms`, "request_timeout"));
      });
      req.on("error", (err) => {
        socket.destroy();
        fail(new ProxyError(`proxied request failed: ${err.message}`, "proxy_request_failed"));
      });
      const unlink = linkAbort(init.signal, () => {
        req?.destroy(new Error("aborted"));
        socket.destroy();
        fail(new ProxyError("request aborted by client", "aborted"));
      });
      req.on("close", unlink);
      bodyToRequest(req, init.body);
    })().catch((err) => {
      fail(err instanceof Error ? err : new ProxyError(String(err)));
    });
  });
}

export async function httpRequest(url: string, init: HttpRequestInit = {}): Promise<Response> {
  const timeoutMs = init.timeoutMs ?? 300000;
  if (!init.proxy) {
    if (init.redirect === "follow") {
      let current = url;
      let response = await directFetch(current, init);
      let hops = 0;
      const max = init.maxRedirects ?? 3;
      while ([301, 302, 303, 307, 308].includes(response.status) && hops < max) {
        const location = response.headers.get("location");
        if (!location) break;
        current = new URL(location, current).toString();
        hops += 1;
        response = await directFetch(current, { ...init, method: response.status === 303 ? "GET" : init.method, body: response.status === 303 ? null : init.body });
      }
      return response;
    }
    return directFetch(url, init);
  }

  let target: URL;
  try {
    target = new URL(url);
  } catch {
    throw new ProxyError(`invalid URL '${url}'`, "invalid_url");
  }
  if (!["http:", "https:"].includes(target.protocol)) {
    throw new ProxyError(`unsupported protocol '${target.protocol}'`, "unsupported_protocol");
  }
  const started = Date.now();
  try {
    const response = await rawRequest(target, init, init.proxy, timeoutMs);
    netLog.debug("proxied request completed", {
      proxyId: init.proxy.id,
      status: response.status,
      latencyMs: Date.now() - started,
    });
    return response;
  } catch (err) {
    netLog.warn("proxied request failed", {
      proxyId: init.proxy.id,
      error: err instanceof Error ? err.message : String(err),
      latencyMs: Date.now() - started,
    });
    throw err;
  }
}

export async function httpJson<T = any>(
  url: string,
  init: HttpRequestInit & { json?: unknown } = {}
): Promise<{ status: number; ok: boolean; data: T; text: string; headers: Headers }> {
  const headers = { ...(init.headers || {}) };
  let body = init.body;
  if (init.json !== undefined) {
    headers["content-type"] = headers["content-type"] || "application/json";
    body = JSON.stringify(init.json);
  }
  const response = await httpRequest(url, { ...init, headers, body });
  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: response.status, ok: response.ok, data, text, headers: response.headers };
}

export { headersToObject };
