import type { Metadata } from "next";
import { loadState } from "@/lib/store/store";
import { serializePrompt } from "@/lib/api/serialize";
import { PromptManager, PromptView, PromptVersionView, BindingView } from "@/components/dashboard/prompts/PromptManager";
import { PromptVersion } from "@/lib/types";
import { getServerT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Prompts" };
export const dynamic = "force-dynamic";

export default async function PromptsPage() {
  const state = await loadState();
 const { t } = await getServerT();
  const prompts: PromptView[] = state.prompts.map((prompt) => {
    const version =
      state.promptVersions.find((v) => v.promptId === prompt.id && v.version === prompt.currentVersion) ||
      [...state.promptVersions].filter((v) => v.promptId === prompt.id).sort((a, b) => b.version - a.version)[0];
    return serializePrompt(prompt, version ? version.content : null) as PromptView;
  });
  const versions: PromptVersionView[] = state.promptVersions.map((v: PromptVersion) => v);
  const bindings: BindingView[] = state.promptBindings.map((b) => ({ ...b }));
  const comboModels = state.modelMap.map((m) => m.virtualModel);
  const modelIds = Array.from(
    new Set([...comboModels, ...state.providers.flatMap((p) => p.modelIds)])
  ).sort();
  const keys = state.apiKeys.filter((k) => !k.revoked).map((k) => ({ id: k.id, name: k.name }));

  return (
    <div className="space-y-5">
      <header>
        <h1 className="page-title">{t("prompts.title")}</h1>
 <p className="mt-0.5 max-w-[72ch] text-[12.5px] leading-relaxed text-ink-500">{t("prompts.subtitle")}</p>
      </header>
      <PromptManager
        prompts={prompts}
        versions={versions}
        bindings={bindings}
        comboModels={comboModels}
        modelIds={modelIds}
        keys={keys}
      />
    </div>
  );
}
