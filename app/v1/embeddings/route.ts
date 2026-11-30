import { NextRequest } from "next/server";
import { loadState } from "@/lib/store/store";
import { authenticateClient, assertModelAllowed, clientIp } from "@/lib/auth/client";
import { executeEmbeddings } from "@/lib/gateway/embeddings";
import { GatewayHttpError } from "@/lib/gateway/types";
import { recordRequestDetached } from "@/lib/gateway/record";
import { jsonResponse, methodNotAllowed, handleOptions } from "@/lib/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = ["POST", "OPTIONS"];

function err(message: string, code: string, status: number) {
  return jsonResponse({ error: { message, type: "invalid_request_error", code, param: null } }, status);
}

export async function OPTIONS() {
  return handleOptions(ALLOWED);
}

export async function GET() {
  return methodNotAllowed(ALLOWED);
}

export async function POST(req: NextRequest) {
  const state = await loadState();
  const ip = clientIp(req);
  const started = Date.now();

  let body: any;
  try {
    body = await req.json();
  } catch {
    return err("Request body is not valid JSON.", "invalid_json", 400);
  }
  if (!body || typeof body !== "object") return err("Request body must be a JSON object.", "invalid_body", 400);
  if (typeof body.model !== "string" || !body.model.trim())
    return err("Field 'model' is required.", "missing_model", 400);
  if (body.input === undefined) return err("Field 'input' is required.", "missing_input", 400);
  if (!(typeof body.input === "string" || Array.isArray(body.input)))
    return err("Field 'input' must be a string or an array of strings.", "invalid_input", 400);

  let auth;
  try {
    auth = authenticateClient(req, state);
    assertModelAllowed(auth.apiKey, body.model);
  } catch (e) {
    if (e instanceof GatewayHttpError) return jsonResponse(e.body, e.status);
    return err("Authentication failed.", "auth_failed", 401);
  }

  try {
    const result = await executeEmbeddings(
      state,
      { model: body.model, input: body.input, dimensions: body.dimensions },
      60000
    );
    const promptTokens = typeof body.input === "string" ? Math.ceil(body.input.length / 4) : body.input.reduce((a: number, s: string) => a + Math.ceil(String(s).length / 4), 0);
    recordRequestDetached({
      model: result.model,
      virtualModel: body.model,
      providerId: result.providerId,
      providerName: result.providerName,
      promptTokens,
      completionTokens: 0,
      latencyMs: Date.now() - started,
      status: 200,
      stream: false,
      fallbacks: 0,
      clientIp: ip,
      apiKeyId: auth.apiKey.id,
      apiKeyRaw: auth.apiKey.key,
    });
    return jsonResponse(result.json, 200, {
      "x-bexxgate-provider": result.providerName,
      "x-bexxgate-model": result.model,
    });
  } catch (e: any) {
    if (e instanceof GatewayHttpError) {
      recordRequestDetached({
        model: body.model,
        virtualModel: body.model,
        providerId: "",
        providerName: "none",
        promptTokens: 0,
        completionTokens: 0,
        latencyMs: Date.now() - started,
        status: e.status,
        error: e.body?.error?.message,
        stream: false,
        fallbacks: 0,
        clientIp: ip,
        apiKeyId: auth.apiKey.id,
        apiKeyRaw: auth.apiKey.key,
      });
      return jsonResponse(e.body, e.status);
    }
    return jsonResponse(
      { error: { message: e?.message || "Embedding request failed.", type: "server_error", code: "internal_error", param: null } },
      500
    );
  }
}
