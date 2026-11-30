import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok } from "@/lib/auth/admin";
import { deleteSession } from "@/lib/auth/admin-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireAdmin(req);
    await deleteSession(params.id);
    return ok({ ok: true });
  } catch (err) {
    return adminError(err);
  }
}
