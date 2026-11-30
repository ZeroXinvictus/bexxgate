import type { Metadata } from "next";
import Link from "next/link";
import { loadState } from "@/lib/store/store";
import { serializeMediaProvider } from "@/lib/api/serialize";
import { MediaManager, MediaView } from "@/components/dashboard/media/MediaManager";
import { Icon } from "@/components/Icon";
import { getServerT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Media" };
export const dynamic = "force-dynamic";

export default async function MediaPage() {
  const state = await loadState();
 const { t } = await getServerT();
  const providers = state.mediaProviders
    .map((p) => serializeMediaProvider(p) as MediaView)
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const pools = state.proxyPools.map((p) => ({ id: p.id, name: p.name }));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t("media.title")}</h1>
 <p className="mt-0.5 max-w-[72ch] text-[12.5px] leading-relaxed text-ink-500">{t("media.subtitle")}</p>
        </div>
        <Link href="/dashboard/proxies" className="btn btn-secondary btn-sm">
          <Icon name="network" size={14} />
          {t("media.proxy_routing")}
        </Link>
      </header>
      <MediaManager providers={providers} pools={pools} />
    </div>
  );
}
