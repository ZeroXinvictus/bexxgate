import { NextRequest } from "next/server";
import { loadState } from "@/lib/store/store";
import { executeChat } from "@/lib/gateway/execute";
import { authenticateClient, assertModelAllowed, clientIp } from "@/lib/auth/client";
import { GatewayHttpError } from "@/lib/gateway/types";
import { recordRequestDetached } from "@/lib/gateway/record";
import { jsonResponse, methodNotAllowed, handleOptions } from "@/lib/api/http";
import { getConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = ["POST", "OPTIONS"];

function openAiErrorBody(message: string, type: string, code: string, status: number) {
  return jsonResponse({ error: { message, type, code, param: null } }, status);
}

export async function OPTIONS() {
  return handleOptions(ALLOWED);
}

export async function GET() {
  return methodNotAllowed(ALLOWED);
}

export async function POST(req: NextRequest) {
  const state = await loadState();
  const cfg = getConfig();
  const ip = clientIp(req);
  const startedAt = Date.now();

  let body: any;
  try {
    body = await req.json();
  } catch {
    return openAiErrorBody("Request body is not valid JSON.", "invalid_request_error", "invalid_json", 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return openAiErrorBody("Request body must be a JSON object.", "invalid_request_error", "invalid_body", 400);
  }
  if (typeof body.model !== "string" || body.model.trim() === "") {
    return openAiErrorBody("Field 'model' is required and must be a non-empty string.", "invalid_request_error", "missing_model", 400);
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return openAiErrorBody("Field 'messages' is required and must be a non-empty array.", "invalid_request_error", "missing_messages", 400);
  }
  for (const m of body.messages) {
    if (!m || typeof m !== "object" || typeof m.role !== "string") {
      return openAiErrorBody("Every message must be an object with a string 'role'.", "invalid_request_error", "invalid_message", 400);
    }
    if (!["system", "user", "assistant", "tool", "developer"].includes(m.role)) {
      return openAiErrorBody(`Unsupported message role '${m.role}'.`, "invalid_request_error", "invalid_role", 400);
    }
  }
  if (body.stream !== undefined && typeof body.stream !== "boolean") {
    return openAiErrorBody("Field 'stream' must be a boolean.", "invalid_request_error", "invalid_stream", 400);
  }
  if (body.tools !== undefined && !Array.isArray(body.tools)) {
    return openAiErrorBody("Field 'tools' must be an array.", "invalid_request_error", "invalid_tools", 400);
  }

  let auth;
  try {
    auth = authenticateClient(req, state);
    assertModelAllowed(auth.apiKey, body.model);
  } catch (err) {
    if (err instanceof GatewayHttpError) return jsonResponse(err.body, err.status);
    return openAiErrorBody("Authentication failed.", "authentication_error", "auth_failed", 401);
  }

  const ac = new AbortController();
  req.signal.addEventListener("abort", () => ac.abort(new Error("client aborted")), { once: true });

  try {
    const exec = await executeChat(state, body, cfg.requestTimeoutMs, ac.signal, { apiKeyId: auth.apiKey.id });

    if (exec.mode === "stream" && exec.stream) {
      const meta = exec.meta;
      const usageP = exec.usagePromise!;
      const streamWithLog = new ReadableStream<Uint8Array>({
        async start(controller) {
          const reader = exec.stream!.getReader();
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              controller.enqueue(value);
            }
          } catch (err) {
            const msg = JSON.stringify({ error: { message: "Upstream stream interrupted.", type: "provider_error" } });
            controller.enqueue(new TextEncoder().encode(`data: ${msg}\n\n`));
          } finally {
            try {
              controller.close();
            } catch {}
            usageP
              .then((usage) =>
                recordRequestDetached({
                  model: meta.model,
                  virtualModel: meta.virtualModel,
                  providerId: meta.providerId,
                  providerName: meta.providerName,
                  promptTokens: usage.promptTokens,
                  completionTokens: usage.completionTokens,
                  latencyMs: Date.now() - meta.startedAt,
                  status: 200,
                  stream: true,
                  fallbacks: meta.fallbacks,
                  clientIp: ip,
                  apiKeyId: auth.apiKey.id,
                  apiKeyRaw: auth.apiKey.key,
                })
              )
              .catch(() => undefined);
          }
        },
      });
      return new Response(streamWithLog, {
        status: 200,
        headers: {
          ...exec.headers,
          "x-bexxgate-provider": exec.meta.providerName,
          "x-bexxgate-model": exec.meta.model,
        },
      });
    }

    const usage = await exec.usagePromise!;
    const latency = Date.now() - startedAt;
    recordRequestDetached({
      model: exec.meta.model,
      virtualModel: exec.meta.virtualModel,
      providerId: exec.meta.providerId,
      providerName: exec.meta.providerName,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      latencyMs: latency,
      status: 200,
      stream: false,
      fallbacks: exec.meta.fallbacks,
      clientIp: ip,
      apiKeyId: auth.apiKey.id,
      apiKeyRaw: auth.apiKey.key,
    });
    return jsonResponse(exec.json, 200, {
      "x-bexxgate-provider": exec.meta.providerName,
      "x-bexxgate-model": exec.meta.model,
      "x-request-id": cryptoRandomId(),
    });
  } catch (err: any) {
    if (err instanceof GatewayHttpError) {
      recordRequestDetached({
        model: body.model,
        virtualModel: body.model,
        providerId: "",
        providerName: "none",
        promptTokens: 0,
        completionTokens: 0,
        latencyMs: Date.now() - startedAt,
        status: err.status,
        error: err.body?.error?.message || "gateway error",
        stream: !!body.stream,
        fallbacks: 0,
        clientIp: ip,
        apiKeyId: auth.apiKey.id,
        apiKeyRaw: auth.apiKey.key,
      });
      return jsonResponse(err.body, err.status);
    }
    const message = err?.message || "Unexpected gateway failure.";
    recordRequestDetached({
      model: body.model,
      virtualModel: body.model,
      providerId: "",
      providerName: "none",
      promptTokens: 0,
      completionTokens: 0,
      latencyMs: Date.now() - startedAt,
      status: 500,
      error: message,
      stream: !!body.stream,
      fallbacks: 0,
      clientIp: ip,
      apiKeyId: auth.apiKey.id,
      apiKeyRaw: auth.apiKey.key,
    });
    return openAiErrorBody(message, "server_error", "internal_error", 500);
  }
}

function cryptoRandomId(): string {
  const bytes = new Uint8Array(12);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return "req_" + Buffer.from(bytes).toString("hex");
}
