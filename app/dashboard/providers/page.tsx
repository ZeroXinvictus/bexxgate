import type { Metadata } from "next";
import { loadState } from "@/lib/store/store";
import { serializeProvider } from "@/lib/api/serialize";
import { ProviderManager, ProviderView } from "@/components/dashboard/providers/ProviderManager";
import { Icon } from "@/components/Icon";

export const metadata: Metadata = { title: "Providers" };
export const dynamic = "force-dynamic";

export default async function ProvidersPage() {
  const state = await loadState();
  const providers: ProviderView[] = state.providers.map((p) => serializeProvider(p) as ProviderView);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="page-title">Providers</h1>
        <p className="mt-0.5 max-w-[70ch] text-[12.5px] leading-relaxed text-ink-500">
          Each row is one upstream account: base URL, encrypted key, and the models it serves.
          A failing key is put on cooldown automatically and skipped until the cooldown ends.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {[
          { label: "429", detail: "cooldown 60 s, or Retry-After" },
          { label: "5xx", detail: "cooldown 30 s" },
          { label: "401 / 403", detail: "cooldown 5 min" },
          { label: "timeout", detail: "treated as 504" },
        ].map((rule) => (
          <span key={rule.label} className="inline-flex items-center gap-1.5 rounded-sm border border-line-subtle bg-surface-card px-2 py-1 text-[11px] text-ink-600 shadow-e1">
            <Icon name="refresh-cw" size={11} className="text-ink-400" />
            <code className="font-mono text-[10.5px] text-ink-800">{rule.label}</code>
            <span className="text-ink-500">{rule.detail}</span>
          </span>
        ))}
      </div>

      <ProviderManager providers={providers} />
    </div>
  );
}
