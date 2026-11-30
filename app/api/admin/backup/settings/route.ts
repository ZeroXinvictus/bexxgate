import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { nextRunAt } from "@/lib/backup/manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    return ok({
      settings: state.backupSettings,
      nextRunAt: state.backupSettings.enabled
        ? state.backupSettings.nextRunAt || nextRunAt(state.backupSettings)
        : null,
    });
  } catch (err) {
    return adminError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    await requireAdmin(req);
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return badRequest("Request body must be a JSON object.", "invalid_body");
    }
    const patch: Record<string, unknown> = {};
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
    if (body.schedule !== undefined) {
      if (!["daily", "weekly"].includes(body.schedule)) {
        return badRequest("Field 'schedule' must be daily or weekly.", "invalid_schedule");
      }
      patch.schedule = body.schedule;
    }
    if (body.hour !== undefined) {
      const hour = Number(body.hour);
      if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
        return badRequest("Field 'hour' must be an integer between 0 and 23.", "invalid_hour");
      }
      patch.hour = hour;
    }
    if (body.retention !== undefined) {
      const retention = Number(body.retention);
      if (!Number.isInteger(retention) || retention < 1 || retention > 365) {
        return badRequest("Field 'retention' must be between 1 and 365.", "invalid_retention");
      }
      patch.retention = retention;
    }
    if (typeof body.includeLogs === "boolean") patch.includeLogs = body.includeLogs;
    if (typeof body.includeSessions === "boolean") patch.includeSessions = body.includeSessions;
    if (typeof body.encrypt === "boolean") patch.encrypt = body.encrypt;

    await updateState((s) => {
      Object.assign(s.backupSettings, patch);
      if (s.backupSettings.enabled) {
        s.backupSettings.nextRunAt = nextRunAt(s.backupSettings, Date.now());
      } else {
        s.backupSettings.nextRunAt = undefined;
      }
    });
    const fresh = (await loadState()).backupSettings;
    return ok({
      settings: fresh,
      nextRunAt: fresh.enabled ? fresh.nextRunAt || nextRunAt(fresh) : null,
    });
  } catch (err) {
    return adminError(err);
  }
}
