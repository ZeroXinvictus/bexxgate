import { NextRequest } from "next/server";
import { executeChat } from "@/lib/gateway/execute";
import { authorizeInbound, errorResponse, recordInbound, sseResponse, SseWriter, requestId } from "@/lib/gateway/inbound";
import { responsesToChat, chatToResponse } from "@/lib/translate/inbound";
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
    return jsonResponse({ error: { message: "Request body is not valid JSON.", type: "invalid_request_error", code: "invalid_json", param: null } }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ error: { message: "Request body must be a JSON object.", type: "invalid_request_error", code: "invalid_body", param: null } }, 400);
  }
  if (typeof body.model !== "string" || !body.model.trim()) {
    return jsonResponse({ error: { message: "Field 'model' is required.", type: "invalid_request_error", code: "missing_model", param: "model" } }, 400);
  }
  if (body.input === undefined || body.input === null) {
    return jsonResponse({ error: { message: "Field 'input' is required.", type: "invalid_request_error", code: "missing_input", param: "input" } }, 400);
  }

  const auth = await authorizeInbound(req, body.model);
  if (auth instanceof Response) return auth;

  const startedAt = Date.now();
  let chat;
  try {
    chat = responsesToChat(body).chat;
  } catch (err: any) {
    return jsonResponse({ error: { message: err?.message || "Invalid input payload.", type: "invalid_request_error", code: "invalid_input", param: "input" } }, 400);
  }

  const cfg = getConfig();
  const ac = new AbortController();
  req.signal.addEventListener("abort", () => ac.abort(new Error("client aborted")), { once: true });

  try {
    const exec = await executeChat(auth.state, chat, cfg.requestTimeoutMs, ac.signal, { apiKeyId: auth.apiKeyId });
    const responseId = requestId().replace("req_", "resp_");

    if (exec.mode === "stream" && exec.stream) {
      const meta = exec.meta;
      const usageP = exec.usagePromise!;
      const parser = new SSEParser();
      const messageId = "msg_" + Math.random().toString(36).slice(2, 10);
      const itemId = "item_" + Math.random().toString(36).slice(2, 10);
      let text = "";
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const writer = new SseWriter(controller);
          writer.event("response.created", {
            type: "response.created",
            response: { id: responseId, object: "response", status: "in_progress", model: body.model },
          });
          writer.event("response.output_item.added", {
            type: "response.output_item.added",
            output_index: 0,
            item: { id: messageId, type: "message", status: "in_progress", role: "assistant", content: [] },
          });
          writer.event("response.content_part.added", {
            type: "response.content_part.added",
            item_id: messageId,
            output_index: 0,
            content_index: 0,
            part: { type: "output_text", text: "", annotations: [] },
          });
          const reader = exec.stream!.getReader();
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              for (const evt of parser.push(value)) {
                if (!evt.data || evt.data === "[DONE]") continue;
                const delta = chunkText(evt.data);
                if (!delta) continue;
                text += delta;
                writer.event("response.output_text.delta", {
                  type: "response.output_text.delta",
                  item_id: messageId,
                  output_index: 0,
                  content_index: 0,
                  delta,
                });
              }
            }
          } finally {
            const usage = await usageP.catch(() => ({ promptTokens: 0, completionTokens: 0 }));
            writer.event("response.output_text.done", {
              type: "response.output_text.done",
              item_id: messageId,
              output_index: 0,
              content_index: 0,
              text,
            });
            writer.event("response.output_item.done", {
              type: "response.output_item.done",
              output_index: 0,
              item: {
                id: messageId,
                type: "message",
                status: "completed",
                role: "assistant",
                content: [{ type: "output_text", text, annotations: [] }],
              },
            });
            writer.event("response.completed", {
              type: "response.completed",
              response: {
                id: responseId,
                object: "response",
                status: "completed",
                model: body.model,
                output_text: text,
                usage: {
                  input_tokens: usage.promptTokens,
                  output_tokens: usage.completionTokens,
                  total_tokens: usage.promptTokens + usage.completionTokens,
                },
              },
            });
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
    const payload = chatToResponse(exec.json, body.model, responseId);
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
    }
    return errorResponse(err);
  }
}
