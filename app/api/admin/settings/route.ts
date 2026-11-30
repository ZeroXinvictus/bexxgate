import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    return ok({
      data: {
        ...state.settings,
        adminUser: (await import("@/lib/config")).getConfig().adminUser,
        dataDir: (await import("@/lib/config")).getConfig().dataDir,
        port: (await import("@/lib/config")).getConfig().port,
      },
    });
  } catch (err) {
    return adminError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireAdmin(req);
    await loadState();
    let body: any;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON.", "invalid_json");
    }

    const patch: Record<string, any> = {};
    if (body.logRetentionHours !== undefined) {
      const n = Number(body.logRetentionHours);
      if (!Number.isFinite(n) || n < 1 || n > 8760)
        return badRequest("logRetentionHours must be between 1 and 8760.", "invalid_retention");
      patch.logRetentionHours = Math.floor(n);
    }
    if (body.defaultStrategy !== undefined) {
      if (!["priority", "round-robin", "least-used"].includes(body.defaultStrategy))
        return badRequest("defaultStrategy must be priority, round-robin, or least-used.", "invalid_strategy");
      patch.defaultStrategy = body.defaultStrategy;
    }
    if (body.fallbackOn429 !== undefined) patch.fallbackOn429 = Boolean(body.fallbackOn429);
    if (body.fallbackOn5xx !== undefined) patch.fallbackOn5xx = Boolean(body.fallbackOn5xx);
    if (body.requestTimeoutMs !== undefined) {
      const n = Number(body.requestTimeoutMs);
      if (!Number.isFinite(n) || n < 1000 || n > 900000)
        return badRequest("requestTimeoutMs must be between 1000 and 900000.", "invalid_timeout");
      patch.requestTimeoutMs = Math.floor(n);
    }
    if (body.publicBaseUrl !== undefined) {
 const v = String(body.publicBaseUrl).trim();
 if (v && !/^https?:\/\/[^\s]+$/i.test(v))
 return badRequest("publicBaseUrl must be an http(s) URL or empty.", "invalid_base_url");
 patch.publicBaseUrl = v.replace(/\/+$/, "");
 }
 if (body.instanceName !== undefined) {
 const v = String(body.instanceName).trim();
 if (!v || v.length > 60) return badRequest("instanceName must be between 1 and 60 characters.", "invalid_instance_name");
 patch.instanceName = v;
 }
 if (body.timezone !== undefined) {
 const v = String(body.timezone).trim();
 if (!v || v.length > 64) return badRequest("timezone must be a valid IANA name.", "invalid_timezone");
 try {
 new Intl.DateTimeFormat("en-US", { timeZone: v }).format(new Date());
 } catch {
 return badRequest("timezone must be a valid IANA name such as Asia/Jakarta.", "invalid_timezone");
 }
 patch.timezone = v;
 }
 if (body.idleTimeoutMinutes !== undefined) {
 const n = Number(body.idleTimeoutMinutes);
 if (!Number.isInteger(n) || n < 5 || n > 1440)
 return badRequest("idleTimeoutMinutes must be between 5 and 1440.", "invalid_idle_timeout");
 patch.idleTimeoutMinutes = n;
 }
 if (body.defaultLocale !== undefined) {
 if (!["en", "id"].includes(body.defaultLocale))
 return badRequest("defaultLocale must be en or id.", "invalid_locale");
 patch.defaultLocale = body.defaultLocale;
 }
 if (body.uiDensity !== undefined) {
 if (!["comfortable", "compact"].includes(body.uiDensity))
 return badRequest("uiDensity must be comfortable or compact.", "invalid_density");
 patch.uiDensity = body.uiDensity;
 }
 if (body.reduceMotion !== undefined) patch.reduceMotion = Boolean(body.reduceMotion);
 if (body.showNavDescriptions !== undefined) patch.showNavDescriptions = Boolean(body.showNavDescriptions);

 await updateState((state) => {
      Object.assign(state.settings, patch);
    });

    const fresh = (await loadState()).settings;
    return ok({ data: fresh });
  } catch (err) {
    return adminError(err);
  }
}
