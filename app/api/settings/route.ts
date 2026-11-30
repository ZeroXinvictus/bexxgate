import { NextRequest } from "next/server";
import { loadState, getState } from "@/lib/store/store";
import { jsonResponse } from "@/lib/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const state = await loadState();
  return jsonResponse({ ...state.settings, locale: state.settings.defaultLocale ?? "en" });
}

export async function PUT(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(
      { error: { message: "Body must be a JSON object.", type: "invalid_request_error", code: "invalid_json", param: null } },
      400
    );
  }
  const { updateState } = await import("@/lib/store/store");
  await updateState((s) => {
    if (typeof body.locale === "string" && ["en", "id"].includes(body.locale)) {
      (s.settings as any).defaultLocale = body.locale;
    }
    if (typeof body.instanceName === "string") (s.settings as any).instanceName = body.instanceName;
    if (typeof body.timezone === "string") (s.settings as any).timezone = body.timezone;
  });
  const fresh = await loadState();
  return jsonResponse({ ...fresh.settings });
}
