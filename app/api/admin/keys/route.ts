import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, createApiKey } from "@/lib/store/store";
import { serializeKey } from "@/lib/api/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    return ok({ data: state.apiKeys.map(serializeKey) });
  } catch (err) {
    return adminError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req);
    await loadState();
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }

    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name) return badRequest("Field 'name' is required.", "missing_name");
    if (name.length > 80) return badRequest("Field 'name' must be 80 characters or fewer.", "invalid_name");

    const requestsLimit = sanitizeInt(body.requestsLimit, 0, 100000000);
    const tokensLimit = sanitizeInt(body.tokensLimit, 0, 100000000000);
    const budgetLimitUsd = sanitizeFloat(body.budgetLimitUsd, 0, 100000000);
    const rpm = sanitizeInt(body.rpm, 0, 100000);
    const allowedModels = Array.isArray(body.allowedModels)
      ? body.allowedModels.filter((m: unknown) => typeof m === "string" && m.trim()).map((m: string) => m.trim())
      : [];

    if (requestsLimit === null || tokensLimit === null || budgetLimitUsd === null || rpm === null)
      return badRequest("Numeric limits must be zero or a positive number.", "invalid_limit");

    const { apiKey } = await createApiKey(name, {
      requestsLimit,
      tokensLimit,
      budgetLimitUsd,
      allowedModels,
      rpm,
    });

    return ok({ data: serializeKey(apiKey), secret: apiKey.key });
  } catch (err) {
    return adminError(err);
  }
}

function sanitizeInt(v: any, min: number, max: number): number | null {
  if (v === undefined || v === null || v === "") return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || !Number.isInteger(n)) return null;
  return n;
}

function sanitizeFloat(v: any, min: number, max: number): number | null {
  if (v === undefined || v === null || v === "") return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}
