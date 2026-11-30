import fs from "fs";
import { NextRequest } from "next/server";
import { requireAdmin, adminError, badRequest } from "@/lib/auth/admin";
import { loadState } from "@/lib/store/store";
import { backupFilePath } from "@/lib/backup/manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const record = state.backups.find((b) => b.id === params.id);
    if (!record) return badRequest("Backup not found.", "not_found");
    const file = backupFilePath(record);
    if (!fs.existsSync(file)) return badRequest("Backup file is missing on disk.", "file_missing");
    const stat = fs.statSync(file);
    const stream = fs.createReadStream(file);
    return new Response(stream as unknown as ReadableStream, {
      status: 200,
      headers: {
        "content-type": "application/json",
        "content-length": String(stat.size),
        "content-disposition": `attachment; filename="${record.file}"`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    return adminError(err);
  }
}
