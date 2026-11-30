import type { Metadata } from "next";
import { loadState } from "@/lib/store/store";
import { serializeProxyEntry, serializeProxyPool } from "@/lib/api/serialize";
import { ProxyManager, PoolView, ProxyView, ScopedTarget } from "@/components/dashboard/proxies/ProxyManager";
import { getServerT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Proxies" };
export const dynamic = "force-dynamic";

export default async function ProxiesPage() {
  const state = await loadState();
 const { t } = await getServerT();
  const now = Date.now();
  const pools: PoolView[] = state.proxyPools.map((pool) => {
    const entries = state.proxies.filter((p) => p.poolId === pool.id);
    return serializeProxyPool(pool, entries.length, entries.filter((p) => p.enabled && p.cooldownUntil <= now).length) as PoolView;
  });
  const proxies: ProxyView[] = state.proxies
    .map((p) => serializeProxyEntry(p) as ProxyView)
    .sort((a, b) => a.label.localeCompare(b.label));
  const providers: ScopedTarget[] = state.providers.map((p) => ({
    id: p.id,
    name: p.name,
    proxyMode: p.proxyMode || "inherit",
    proxyPoolId: p.proxyPoolId || null,
  }));
  const mediaProviders: ScopedTarget[] = state.mediaProviders.map((p) => ({
    id: p.id,
    name: p.name,
    proxyMode: p.proxyMode || "inherit",
    proxyPoolId: p.proxyPoolId || null,
  }));
  const keys: ScopedTarget[] = state.apiKeys
    .filter((k) => !k.revoked)
    .map((k) => ({
      id: k.id,
      name: k.name,
      proxyMode: k.proxyMode || "inherit",
      proxyPoolId: k.proxyPoolId || null,
    }));

  return (
    <div className="space-y-5">
      <header>
        <h1 className="page-title">{t("proxies.title")}</h1>
 <p className="mt-0.5 max-w-[72ch] text-[12.5px] leading-relaxed text-ink-500">{t("proxies.subtitle")}</p>
      </header>
      <ProxyManager pools={pools} proxies={proxies} providers={providers} mediaProviders={mediaProviders} keys={keys} />
    </div>
  );
}
