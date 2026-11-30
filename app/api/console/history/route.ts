import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { getConsoleBuffer } from "@/lib/logger";
import { loggerFor } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    loggerFor("auth").debug("console history read");
    return ok({ records: getConsoleBuffer() });
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireAdmin(req);
    const { clearConsoleBuffer } = await import("@/lib/logger");
    clearConsoleBuffer();
    loggerFor("auth").info("console buffer cleared", {});
    return ok({ ok: true });
  } catch (err) {
    return adminError(err);
  }
}
