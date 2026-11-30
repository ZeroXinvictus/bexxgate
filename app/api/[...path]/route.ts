import { NextRequest } from "next/server";
import { unknownRoute } from "@/lib/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: { path: string[] } };

function notFound(ctx: Ctx) {
  const path = ["api", ...(ctx.params.path || [])].join("/");
  return unknownRoute(path);
}

export async function GET(req: NextRequest, ctx: Ctx) {
  return notFound(ctx);
}
export async function POST(req: NextRequest, ctx: Ctx) {
  return notFound(ctx);
}
export async function PUT(req: NextRequest, ctx: Ctx) {
  return notFound(ctx);
}
export async function PATCH(req: NextRequest, ctx: Ctx) {
  return notFound(ctx);
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  return notFound(ctx);
}
