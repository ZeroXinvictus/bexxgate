import type { Metadata } from "next";
import Link from "next/link";
import { loadState } from "@/lib/store/store";
import { PlaygroundTabs, TesterRunView } from "@/components/dashboard/PlaygroundLab";
import { Icon } from "@/components/Icon";
import { getServerT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Playground" };
export const dynamic = "force-dynamic";

export default async function PlaygroundPage() {
  const state = await loadState();
 const { t } = await getServerT();
  const comboModels = state.modelMap.filter((m) => m.enabled).map((m) => m.virtualModel);
  const passthrough = state.providers
    .filter((p) => p.enabled)
    .flatMap((p) => p.modelIds)
    .filter((m) => !comboModels.includes(m));
  const models = [...comboModels, ...Array.from(new Set(passthrough))];
 const history: TesterRunView[] = state.testerRuns.map((run) => ({ ...run }));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t("playground.title")}</h1>
 <p className="mt-0.5 max-w-[70ch] text-[12.5px] leading-relaxed text-ink-500">{t("playground.subtitle")}</p>
        </div>
        <Link href="/dashboard/logs" className="btn btn-secondary btn-sm">
          <Icon name="scroll-text" size={14} />
          {t("playground.watch_log")}
        </Link>
      </header>

      {models.length === 0 ? (
        <div className="card grid place-items-center border-dashed px-4 py-16 text-center">
          <Icon name="route" size={22} className="text-ink-300" />
          <h2 className="mt-2 text-[14px] font-semibold text-ink-900">{t("playground.no_model_title")}</h2>
          <p className="mt-1 max-w-[46ch] text-[12px] leading-relaxed text-ink-500">
            Add a provider, then create a combo. Combos appear here first because they are the
            names clients should use.
          </p>
          <div className="mt-3 flex gap-2">
            <Link href="/dashboard/providers" className="btn btn-secondary btn-sm">{t("playground.providers_cta")}</Link>
            <Link href="/dashboard/combos" className="btn btn-primary btn-sm">{t("playground.combos_cta")}</Link>
          </div>
        </div>
      ) : (
        <PlaygroundTabs models={models} history={history} />
      )}
    </div>
  );
}
