import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { testMediaProvider } from "@/lib/media/execute";
import { resolveProxy } from "@/lib/net/proxy";
import { serializeMediaProvider } from "@/lib/api/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const provider = state.mediaProviders.find((p) => p.id === params.id);
    if (!provider) return badRequest("Media provider not found.", "not_found");
    const proxy = resolveProxy(state, { providerId: provider.id });
    const result = await testMediaProvider(provider, 15000, proxy);
    await updateState((s) => {
      const row = s.mediaProviders.find((p) => p.id === params.id);
      if (row) {
        row.lastTestAt = Date.now();
        row.lastTestOk = result.ok;
      }
    });
    const fresh = (await loadState()).mediaProviders.find((p) => p.id === params.id)!;
    return ok({ result, provider: serializeMediaProvider(fresh) });
  } catch (err) {
    return adminError(err);
  }
}
