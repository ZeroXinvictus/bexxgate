import type { Metadata } from "next";
import Link from "next/link";
import { loadState } from "@/lib/store/store";
import { ComboManager, ComboView, ProviderOption } from "@/components/dashboard/combos/ComboManager";
import { Icon } from "@/components/Icon";

export const metadata: Metadata = { title: "Combos" };
export const dynamic = "force-dynamic";

export default async function CombosPage() {
  const state = await loadState();

  const options: ProviderOption[] = state.providers.map((p) => ({
    id: p.id,
    name: p.name,
    type: p.type,
    modelIds: p.modelIds,
    enabled: p.enabled,
  }));

  const combos: ComboView[] = state.modelMap.map((m) => ({
    virtualModel: m.virtualModel,
    strategy: m.strategy,
    enabled: m.enabled,
    providers: m.providers.map((lane) => {
      const provider = state.providers.find((p) => p.id === lane.providerId);
      return {
        providerId: lane.providerId,
        providerName: provider?.name || "deleted provider",
        providerEnabled: provider?.enabled ?? false,
        providerType: provider?.type || "unknown",
        modelIds: lane.modelIds,
        weight: lane.weight,
      };
    }),
  }));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Combos</h1>
          <p className="mt-0.5 max-w-[70ch] text-[12.5px] leading-relaxed text-ink-500">
            One virtual model name, several provider lanes. The router tries lane 1, then the
            next, and stops at the first success.
          </p>
        </div>
        <Link href="/dashboard/providers" className="btn btn-secondary btn-sm">
          <Icon name="server" size={14} />
          Manage providers
        </Link>
      </header>

      <ComboManager combos={combos} options={options} />
    </div>
  );
}
