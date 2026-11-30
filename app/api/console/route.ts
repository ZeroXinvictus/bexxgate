import { NextRequest } from "next/server";
import { requireAdmin, adminError, badRequest } from "@/lib/auth/admin";
import { loggerFor } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest) {
  try {
    await requireAdmin(req);
    return badRequest("Use the console settings endpoint.", "wrong_endpoint");
  } catch (err) {
    return adminError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireAdmin(req);
    const { clearConsoleBuffer } = await import("@/lib/logger");
    clearConsoleBuffer();
    loggerFor("auth").info("console cleared", {});
    const { ok } = await import("@/lib/auth/admin");
    return ok({ ok: true });
  } catch (err) {
    return adminError(err);
  }
}
