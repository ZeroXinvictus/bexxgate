import { NextRequest } from "next/server";
import { authorizeInbound } from "@/lib/gateway/inbound";
import { anthropicToChat, countTokensApprox } from "@/lib/translate/inbound";
import { methodNotAllowed, handleOptions, jsonResponse } from "@/lib/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = ["POST", "OPTIONS"];

export async function OPTIONS() {
  return handleOptions(ALLOWED);
}

export function GET() {
  return methodNotAllowed(ALLOWED);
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

  const auth = await authorizeInbound(req, body.model);
  if (auth instanceof Response) return auth;

  const chat = anthropicToChat(body);
  const tokens = countTokensApprox(chat.messages as any[]);
  return jsonResponse({ input_tokens: tokens });
}
