import { NextRequest } from "next/server";
import { requireAdmin, adminError, ok, badRequest } from "@/lib/auth/admin";
import { loadState, updateState } from "@/lib/store/store";
import { decryptSecret } from "@/lib/encrypt";
import { testProvider } from "@/lib/providers/test";
import { serializeProvider } from "@/lib/api/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: { id: string };
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin(req);
    const state = await loadState();
    const provider = state.providers.find((p) => p.id === params.id);
    if (!provider) return badRequest("Provider not found.", "not_found");

    let plain = "";
    try {
      plain = decryptSecret(provider.apiKeyEnc);
    } catch {
      return badRequest("The stored API key cannot be decrypted with the current secret.", "undecryptable_key");
    }

    const result = await testProvider(provider, plain, 15000);

    await updateState((state) => {
      const p = state.providers.find((x) => x.id === params.id);
      if (p) {
        p.lastTestAt = Date.now();
        p.lastTestOk = result.ok;
      }
    });

    const fresh = (await loadState()).providers.find((p) => p.id === params.id)!;
    return ok({ result, provider: serializeProvider(fresh) });
  } catch (err) {
    return adminError(err);
  }
}
