import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { deleteBackupFile } from "@/lib/backup/manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const record = state.backups.find((b) => b.id === params.id);
    if (!record) return badRequest("Backup not found.", "not_found");
    deleteBackupFile(record);
    await updateState((s) => {
      s.backups = s.backups.filter((b) => b.id !== params.id);
    });
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return adminError(err);
  }
}
