import { NextRequest } from "next/server";
import { executeChat } from "@/lib/gateway/execute";
import { authorizeInbound, errorResponse, recordInbound, sseResponse, SseWriter, requestId } from "@/lib/gateway/inbound";
import { anthropicToChat, chatToAnthropic } from "@/lib/translate/inbound";
import { SSEParser } from "@/lib/translate/sse";
import { methodNotAllowed, handleOptions, jsonResponse } from "@/lib/api/http";
import { getConfig } from "@/lib/config";
import { GatewayHttpError } from "@/lib/gateway/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = ["POST", "OPTIONS"];

export async function OPTIONS() {
  return handleOptions(ALLOWED);
}

export function GET() {
  return methodNotAllowed(ALLOWED);
}

function chunkText(data: string): string {
  try {
    const parsed = JSON.parse(data);
    return parsed?.choices?.[0]?.delta?.content || "";
  } catch {
    return "";
  }
}

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(
      { type: "error", error: { type: "invalid_request_error", message: "Request body is not valid JSON." } },
      400
    );
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse(
      { type: "error", error: { type: "invalid_request_error", message: "Request body must be a JSON object." } },
      400
    );
  }
  if (typeof body.model !== "string" || !body.model.trim()) {
    return jsonResponse(
      { type: "error", error: { type: "invalid_request_error", message: "Field 'model' is required." } },
      400
    );
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return jsonResponse(
      { type: "error", error: { type: "invalid_request_error", message: "Field 'messages' must be a non-empty array." } },
      400
    );
  }

  const auth = await authorizeInbound(req, body.model);
  if (auth instanceof Response) return auth;

  const startedAt = Date.now();
  const chat = anthropicToChat(body);
  const cfg = getConfig();
  const ac = new AbortController();
  req.signal.addEventListener("abort", () => ac.abort(new Error("client aborted")), { once: true });

  try {
    const exec = await executeChat(auth.state, chat, cfg.requestTimeoutMs, ac.signal, { apiKeyId: auth.apiKeyId });
    if (exec.mode === "stream" && exec.stream) {
      const meta = exec.meta;
      const usageP = exec.usagePromise!;
      const parser = new SSEParser();
      const messageId = "msg_" + requestId().slice(4, 16);
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const writer = new SseWriter(controller);
          writer.event("message_start", {
            type: "message_start",
            message: {
              id: messageId,
              type: "message",
              role: "assistant",
              model: body.model,
              content: [],
              stop_reason: null,
              stop_sequence: null,
              usage: { input_tokens: 0, output_tokens: 0 },
            },
          });
          writer.event("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
          writer.event("ping", { type: "ping" });
          const reader = exec.stream!.getReader();
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              for (const evt of parser.push(value)) {
                if (!evt.data || evt.data === "[DONE]") continue;
                const delta = chunkText(evt.data);
                if (!delta) continue;
                writer.event("content_block_delta", {
                  type: "content_block_delta",
                  index: 0,
                  delta: { type: "text_delta", text: delta },
                });
              }
            }
          } finally {
            const usage = await usageP.catch(() => ({ promptTokens: 0, completionTokens: 0 }));
            writer.event("content_block_stop", { type: "content_block_stop", index: 0 });
            writer.event("message_delta", {
              type: "message_delta",
              delta: { stop_reason: "end_turn", stop_sequence: null },
              usage: { output_tokens: usage.completionTokens },
            });
            writer.event("message_stop", { type: "message_stop" });
            writer.close();
            recordInbound(auth, {
              model: meta.model,
              virtualModel: meta.virtualModel,
              providerId: meta.providerId,
              providerName: meta.providerName,
              promptTokens: usage.promptTokens,
              completionTokens: usage.completionTokens,
              stream: true,
              fallbacks: meta.fallbacks,
              startedAt,
              status: 200,
            });
          }
        },
        cancel() {
          ac.abort(new Error("client aborted"));
        },
      });
      return sseResponse(stream, {
        "x-bexxgate-provider": meta.providerName,
        "x-bexxgate-model": meta.model,
        "x-request-id": requestId(),
      });
    }

    const usage = await exec.usagePromise!;
    const payload = chatToAnthropic(exec.json, body.model);
    recordInbound(auth, {
      model: exec.meta.model,
      virtualModel: exec.meta.virtualModel,
      providerId: exec.meta.providerId,
      providerName: exec.meta.providerName,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      stream: false,
      fallbacks: exec.meta.fallbacks,
      startedAt,
      status: 200,
    });
    return jsonResponse(payload, 200, {
      "x-bexxgate-provider": exec.meta.providerName,
      "x-bexxgate-model": exec.meta.model,
      "x-request-id": requestId(),
    });
  } catch (err) {
    if (err instanceof GatewayHttpError) {
      recordInbound(auth, {
        model: body.model,
        providerId: "",
        providerName: "none",
        promptTokens: 0,
        completionTokens: 0,
        stream: body.stream === true,
        fallbacks: 0,
        startedAt,
        status: err.status,
        error: err.body?.error?.message,
      });
      return jsonResponse(
        { type: "error", error: { type: "api_error", message: err.body?.error?.message || "Gateway error." } },
        err.status
      );
    }
    return errorResponse(err);
  }
}
