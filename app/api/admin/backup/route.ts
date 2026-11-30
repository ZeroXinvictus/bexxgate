import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { serializeBackup } from "@/lib/api/serialize";
import { createBackup, nextRunAt } from "@/lib/backup/manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    return ok({
      data: state.backups.map(serializeBackup),
      settings: state.backupSettings,
      nextRunAt: state.backupSettings.enabled
        ? state.backupSettings.nextRunAt || nextRunAt(state.backupSettings)
        : null,
    });
  } catch (err) {
    return adminError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req);
    let body: any = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    if (body !== null && typeof body !== "object") {
      return badRequest("Request body must be a JSON object.", "invalid_body");
    }
    const record = await createBackup({
      includeLogs: typeof body.includeLogs === "boolean" ? body.includeLogs : undefined,
      includeSessions: typeof body.includeSessions === "boolean" ? body.includeSessions : undefined,
      encrypt: typeof body.encrypt === "boolean" ? body.encrypt : undefined,
      label: typeof body.label === "string" ? body.label : undefined,
    });
    const state = await loadState();
    return ok({
      data: serializeBackup(record),
      settings: state.backupSettings,
      nextRunAt: state.backupSettings.enabled
        ? state.backupSettings.nextRunAt || nextRunAt(state.backupSettings)
        : null,
    });
  } catch (err) {
    return adminError(err);
  }
}
