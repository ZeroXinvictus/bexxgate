import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { getConsoleSettings, setConsoleSettings, LOG_LEVELS } from "@/lib/logger";
import { loggerFor } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    return ok(getConsoleSettings());
  } catch (err) {
    return adminError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    await requireAdmin(req);
    const body = await req.json().catch(() => ({}));
    if (typeof body !== "object" || body === null) return badRequest("Body must be a JSON object.");
    const minLevel = body.minLevel;
    if (minLevel !== undefined && !LOG_LEVELS.includes(minLevel)) {
      return badRequest(`minLevel must be one of ${LOG_LEVELS.join(", ")}.`);
    }
    const retentionHours = body.retentionHours;
    if (retentionHours !== undefined && (!Number.isFinite(retentionHours) || retentionHours < 1 || retentionHours > 24 * 365)) {
      return badRequest("retentionHours must be between 1 and 8760.");
    }
    const bufferLines = body.bufferLines;
    if (bufferLines !== undefined && (!Number.isInteger(bufferLines) || bufferLines < 50 || bufferLines > 50000)) {
      return badRequest("bufferLines must be an integer between 50 and 50000.");
    }
    const settings = setConsoleSettings({ minLevel, retentionHours, bufferLines });
    loggerFor("auth").info("console settings updated", { ...settings });
    return ok(settings);
  } catch (err) {
    return adminError(err);
  }
}
