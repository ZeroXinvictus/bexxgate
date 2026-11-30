import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, adminError } from "@/lib/auth/admin";
import { getLogger } from "@/lib/logger";
import { loggerFor } from "@/lib/logger";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const settings = getLogger().getSettings();
    const filePath = settings.filePath;
    let content = "";
    try {
      content = await import("fs").then((m) => m.promises.readFile(filePath, "utf8"));
    } catch {
      content = "";
    }
    loggerFor("auth").debug("console download requested", { filePath });
    const res = new NextResponse(content, {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "content-disposition": `attachment; filename="${path.basename(filePath) || "console.log"}"`,
      },
    });
    return res;
  } catch (err) {
    return adminError(err);
  }
}
