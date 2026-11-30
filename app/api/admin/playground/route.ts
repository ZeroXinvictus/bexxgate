import { NextRequest } from "next/server";
import { requireAdmin, adminError, badRequest } from "@/lib/auth/admin";
import { loadState } from "@/lib/store/store";
import { executeChat } from "@/lib/gateway/execute";
import { GatewayHttpError } from "@/lib/gateway/types";
import { jsonResponse } from "@/lib/api/http";
import { recordRequestDetached } from "@/lib/gateway/record";
import { getConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req);
  } catch (err) {
    return adminError(err);
  }

  const state = await loadState();
  const cfg = getConfig();
  const started = Date.now();

  let body: any;
  try {
    body = await req.json();
  } catch {
    return badRequest("Request body is not valid JSON.", "invalid_json");
  }
  if (typeof body?.model !== "string" || !body.model.trim())
    return badRequest("Field 'model' is required.", "missing_model");
  if (!Array.isArray(body?.messages) || body.messages.length === 0)
    return badRequest("Field 'messages' must be a non-empty array.", "missing_messages");

  const stream = Boolean(body.stream);

  try {
    const exec = await executeChat(
      state,
      {
        model: body.model,
        messages: body.messages,
        stream,
        temperature: typeof body.temperature === "number" ? body.temperature : undefined,
        max_tokens: typeof body.max_tokens === "number" ? body.max_tokens : undefined,
      },
      cfg.requestTimeoutMs,
 undefined,
 { apiKeyId: typeof body.apiKeyId === "string" ? body.apiKeyId : undefined }
 );

    if (exec.mode === "stream" && exec.stream) {
      const meta = exec.meta;
      const usageP = exec.usagePromise!;
      const wrapped = new ReadableStream<Uint8Array>({
        async start(controller) {
          const reader = exec.stream!.getReader();
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              controller.enqueue(value);
            }
          } catch {
          } finally {
            try {
              controller.close();
            } catch {}
            usageP.then((u) =>
              recordRequestDetached({
                model: meta.model,
                virtualModel: meta.virtualModel,
                providerId: meta.providerId,
                providerName: meta.providerName,
                promptTokens: u.promptTokens,
                completionTokens: u.completionTokens,
                latencyMs: Date.now() - meta.startedAt,
                status: 200,
                stream: true,
                fallbacks: meta.fallbacks,
                clientIp: "playground",
              })
            );
          }
        },
      });
      return new Response(wrapped, { status: 200, headers: exec.headers });
    }

    const usage = await exec.usagePromise!;
    recordRequestDetached({
      model: exec.meta.model,
      virtualModel: exec.meta.virtualModel,
      providerId: exec.meta.providerId,
      providerName: exec.meta.providerName,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      latencyMs: Date.now() - started,
      status: 200,
      stream: false,
      fallbacks: exec.meta.fallbacks,
      clientIp: "playground",
    });
    return jsonResponse({ ...exec.json, bexx_provider: exec.meta.providerName, bexx_latency_ms: Date.now() - started });
  } catch (err: any) {
    if (err instanceof GatewayHttpError) return jsonResponse(err.body, err.status);
    return jsonResponse(
      { error: { message: err?.message || "Playground request failed.", type: "server_error", code: "internal_error", param: null } },
      500
    );
  }
}
