import type { Metadata } from "next";
import { loadState } from "@/lib/store/store";
import { getConfig } from "@/lib/config";
import { cliCatalog } from "@/lib/cli/catalog";
import { ToolsManager, CatalogTool, CustomTool } from "@/components/dashboard/tools/ToolsManager";
import { getServerT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "CLI tools" };
export const dynamic = "force-dynamic";

export default async function ToolsPage() {
  const state = await loadState();
 const { t } = await getServerT();
  const catalog: CatalogTool[] = cliCatalog.map((tool) => ({
    ...tool,
    rendered: tool.snippet,
  }));
  const custom: CustomTool[] = state.cliTools.map((tool) => ({ ...tool, install: tool.install || {} }));
  const combo = state.modelMap.find((m) => m.enabled)?.virtualModel;
  const firstModel = combo || state.providers.flatMap((p) => p.modelIds)[0] || "";
  const initialBaseUrl = state.settings.publicBaseUrl || `http://localhost:${getConfig().port}`;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="page-title">{t("tools.title")}</h1>
 <p className="mt-0.5 max-w-[72ch] text-[12.5px] leading-relaxed text-ink-500">{t("tools.subtitle")}</p>
      </header>
      <ToolsManager catalog={catalog} custom={custom} initialBaseUrl={initialBaseUrl} initialModel={firstModel} />
    </div>
  );
}
