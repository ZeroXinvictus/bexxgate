import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState } from "@/lib/store/store";
import { restoreBackup } from "@/lib/backup/manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface Params {
  params: { id: string };
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    let body: any = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    if (body?.confirm !== true) {
      return badRequest("Send { \"confirm\": true } to restore a backup.", "confirmation_required");
    }
    const state = await loadState();
    const record = state.backups.find((b) => b.id === params.id);
    if (!record) return badRequest("Backup not found.", "not_found");
    const counts = await restoreBackup(record, {
      includeSessions: body?.includeSessions === true,
      includeLogs: body?.includeLogs === true,
    });
    return ok({ ok: true, id: params.id, collections: counts });
  } catch (err) {
    if (err instanceof Error && /checksum|not a BexxGate backup|corrupt|parse/i.test(err.message)) {
      return badRequest(err.message, "backup_invalid");
    }
    return adminError(err);
  }
}
