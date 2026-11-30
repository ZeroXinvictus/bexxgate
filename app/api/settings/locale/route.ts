import { NextRequest } from "next/server";
import { loadState } from "@/lib/store/store";
import { jsonResponse } from "@/lib/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const state = await loadState();
  const locale = (state.settings as any).defaultLocale ?? "en";
  return jsonResponse({ locale });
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
  const locale = typeof body.locale === "string" ? body.locale : null;
  if (!locale || !["en", "id"].includes(locale)) {
    return jsonResponse(
      { error: { message: "locale must be one of: en, id.", type: "invalid_request_error", code: "invalid_locale", param: "locale" } },
      400
    );
  }
  const { updateState } = await import("@/lib/store/store");
  await updateState((s) => {
    (s.settings as any).defaultLocale = locale;
  });
  return jsonResponse({ ok: true, locale });
}
