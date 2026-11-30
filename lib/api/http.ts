import { NextRequest } from "next/server";

export function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export function jsonError(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return jsonResponse(body, status, headers);
}

export function handleOptions(allowed: string[]): Response {
  return new Response(null, {
    status: 204,
    headers: {
      allow: allowed.join(", "),
      "access-control-allow-origin": "*",
      "access-control-allow-methods": allowed.join(", "),
      "access-control-allow-headers": "authorization, content-type, x-api-key",
      "access-control-max-age": "86400",
    },
  });
}

export function methodNotAllowed(allowed: string[]): Response {
  return jsonResponse(
    {
      error: {
        message: `Method not allowed. Allowed methods: ${allowed.join(", ")}.`,
        type: "invalid_request_error",
        code: "method_not_allowed",
        param: null,
      },
    },
    405,
    { allow: allowed.join(", ") }
  );
}

export function unknownRoute(path: string): Response {
  return jsonResponse(
    {
      error: {
        message: `No API route matches '/${path}'.`,
        type: "invalid_request_error",
        code: "route_not_found",
        param: null,
      },
    },
    404
  );
}

export async function readJsonBody(req: NextRequest): Promise<any> {
  const text = await req.text();
  if (!text.trim()) {
    throw Object.assign(new Error("Request body is empty. Send a JSON object."), { status: 400 });
  }
  try {
    return JSON.parse(text);
  } catch {
    throw Object.assign(new Error("Request body is not valid JSON."), { status: 400 });
  }
}
