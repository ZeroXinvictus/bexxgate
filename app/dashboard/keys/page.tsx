import type { Metadata } from "next";
import { loadState } from "@/lib/store/store";
import { serializeKey } from "@/lib/api/serialize";
import { KeyManager, KeyView } from "@/components/dashboard/keys/KeyManager";
import { Icon } from "@/components/Icon";

export const metadata: Metadata = { title: "API keys" };
export const dynamic = "force-dynamic";

export default async function KeysPage() {
  const state = await loadState();
  const keys: KeyView[] = state.apiKeys.map((k) => serializeKey(k) as KeyView);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="page-title">API keys</h1>
        <p className="mt-0.5 max-w-[70ch] text-[12.5px] leading-relaxed text-ink-500">
          Client credentials for /v1. Each key can carry a request cap, a token cap, a dollar
          budget, a per-minute limit, and a model allowlist.
        </p>
      </header>

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md" style={{ background: "var(--surface-inset)", color: "var(--ink-600)" }}>
            <Icon name="terminal" size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium text-ink-900">Send it as a bearer token</p>
            <code className="mt-1 block overflow-x-auto whitespace-nowrap rounded-sm bg-surface-inset px-2 py-1 font-mono text-[11.5px] text-ink-700">
              Authorization: Bearer bexx_...
            </code>
          </div>
        </div>
        <p className="text-[11.5px] leading-relaxed text-ink-500 sm:max-w-[38ch]">
          The gateway accepts the key in <code className="font-mono">Authorization</code> or
          <code className="ml-1 font-mono">x-api-key</code>.
        </p>
      </div>

      <KeyManager keys={keys} />
    </div>
  );
}
