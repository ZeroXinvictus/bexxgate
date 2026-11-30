import type { Metadata } from "next";
import Link from "next/link";
import { loadState } from "@/lib/store/store";
import { getConfig } from "@/lib/config";
import { getServerT } from "@/lib/i18n/server";
import { SettingsForm, SettingsView } from "@/components/dashboard/SettingsForm";
import { SecurityPanel } from "@/components/dashboard/SecurityPanel";
import { LogPanel } from "@/components/dashboard/LogPanel";
import { AppearancePanel } from "@/components/dashboard/AppearancePanel";
import { BackupPanel } from "@/components/dashboard/BackupPanel";
import { Icon } from "@/components/Icon";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

const TABS = ["general", "security", "proxy", "log", "appearance", "backup"] as const;
type TabId = (typeof TABS)[number];

function isTab(value: string | undefined): value is TabId {
  return typeof value === "string" && (TABS as readonly string[]).includes(value);
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: { tab?: string };
}) {
  const state = await loadState();
  const cfg = getConfig();
 const { t } = await getServerT();

  const initial: SettingsView = {
    logRetentionHours: state.settings.logRetentionHours,
    defaultStrategy: state.settings.defaultStrategy,
    fallbackOn429: state.settings.fallbackOn429,
    fallbackOn5xx: state.settings.fallbackOn5xx,
    requestTimeoutMs: state.settings.requestTimeoutMs,
    publicBaseUrl: state.settings.publicBaseUrl,
    instanceName: state.settings.instanceName,
    timezone: state.settings.timezone,
    defaultLocale: state.settings.defaultLocale,
    idleTimeoutMinutes: state.settings.idleTimeoutMinutes,
    uiDensity: state.settings.uiDensity,
    reduceMotion: state.settings.reduceMotion,
    showNavDescriptions: state.settings.showNavDescriptions,
  };

  const env = [
    { label: "Admin user", value: cfg.adminUser },
    { label: "Data folder", value: cfg.dataDir },
    { label: "Port", value: String(cfg.port) },
    { label: "Encryption secret", value: cfg.encryptionSecret ? "set" : "missing" },
    { label: "Runtime", value: `node ${process.version}` },
  ];

  const tabs: { id: TabId; key: string; icon: string }[] = [
    { id: "general", key: "settings_tabs.general", icon: "sliders-horizontal" },
    { id: "security", key: "settings_tabs.security", icon: "shield-check" },
    { id: "proxy", key: "settings_tabs.proxy", icon: "network" },
    { id: "log", key: "settings_tabs.log", icon: "scroll-text" },
    { id: "appearance", key: "settings_tabs.appearance", icon: "image" },
    { id: "backup", key: "settings_tabs.backup", icon: "database" },
  ];

  const initialTab: TabId = isTab(searchParams?.tab) ? searchParams.tab : "general";

  return (
    <div className="space-y-5">
      <header>
        <h1 className="page-title">Settings</h1>
        <p className="mt-0.5 max-w-[70ch] text-[12.5px] leading-relaxed text-ink-500">
          Routing defaults, retention, security, interface density, and backups. Provider
          credentials live on the Providers page; exit addresses live on the Proxies page.
        </p>
      </header>

      <nav
        className="flex flex-wrap gap-1 border-b border-line-subtle"
        role="tablist"
        aria-label="Settings sections"
      >
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            href={`/dashboard/settings?tab=${tab.id}`}
            role="tab"
            aria-selected={initialTab === tab.id ? "true" : "false"}
            scroll={false}
            className={
              "flex min-h-[44px] items-center gap-2 rounded-sm px-3 py-2 text-[13px] transition-colors " +
              (initialTab === tab.id
                ? "border-b-2 border-brand-600 font-medium text-ink-900"
                : "border-b-2 border-transparent text-ink-500 hover:text-ink-800")
            }
          >
            <Icon name={tab.icon} size={15} />
            {t(tab.key)}
          </Link>
        ))}
      </nav>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <div>
          {initialTab === "security" ? (
            <SecurityPanel />
          ) : initialTab === "proxy" ? (
            <section className="card p-4" aria-labelledby="proxy-tab-title">
              <h2 id="proxy-tab-title" className="text-[13px] font-semibold text-ink-900">
                Outbound proxy routing
              </h2>
              <p className="mt-1 max-w-[60ch] text-[12px] leading-relaxed text-ink-500">
                Pools, entries, and per-key or per-provider overrides live on their own page so
                the assignment table has room to breathe.
              </p>
              <dl className="mt-3 grid gap-2 sm:grid-cols-3">
                <div className="rounded-md border border-line-subtle bg-surface-inset px-3 py-2">
                  <dt className="text-[11px] text-ink-500">Pools</dt>
                  <dd className="mono-num text-[16px] font-semibold text-ink-900">
                    {state.proxyPools.length}
                  </dd>
                </div>
                <div className="rounded-md border border-line-subtle bg-surface-inset px-3 py-2">
                  <dt className="text-[11px] text-ink-500">Proxy entries</dt>
                  <dd className="mono-num text-[16px] font-semibold text-ink-900">
                    {state.proxies.length}
                  </dd>
                </div>
                <div className="rounded-md border border-line-subtle bg-surface-inset px-3 py-2">
                  <dt className="text-[11px] text-ink-500">Assignments</dt>
                  <dd className="mono-num text-[16px] font-semibold text-ink-900">
                    {state.proxyAssignments.length}
                  </dd>
                </div>
              </dl>
              <div className="mt-4">
                <Link href="/dashboard/proxies" className="btn btn-primary btn-sm">
                  <Icon name="network" size={14} />
                  Open proxy manager
                </Link>
              </div>
            </section>
          ) : initialTab === "log" ? (
            <LogPanel initial={initial.logRetentionHours} />
          ) : initialTab === "appearance" ? (
            <AppearancePanel
              initial={{
                instanceName: state.settings.instanceName,
                timezone: state.settings.timezone,
                defaultLocale: state.settings.defaultLocale,
                idleTimeoutMinutes: state.settings.idleTimeoutMinutes,
                uiDensity: state.settings.uiDensity,
                reduceMotion: state.settings.reduceMotion,
                showNavDescriptions: state.settings.showNavDescriptions,
              }}
            />
          ) : initialTab === "backup" ? (
            <BackupPanel />
          ) : (
            <SettingsForm initial={initial} />
          )}
        </div>

        <div className="space-y-4">
          <section className="card overflow-hidden" aria-labelledby="runtime-title">
            <h2
              id="runtime-title"
              className="border-b border-line-subtle px-4 py-3 text-[13px] font-semibold text-ink-900"
            >
              Runtime, read only
            </h2>
            <dl className="divide-y divide-[color:var(--line-subtle)]">
              {env.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-3 px-4 py-2.5">
                  <dt className="text-[11.5px] text-ink-500">{row.label}</dt>
                  <dd className="max-w-[60%] break-all text-right font-mono text-[11px] text-ink-800">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="card p-4" aria-labelledby="ops-title">
            <h2 id="ops-title" className="text-[13px] font-semibold text-ink-900">
              Operational notes
            </h2>
            <ul className="mt-2 space-y-2 text-[11.5px] leading-relaxed text-ink-600">
              <li className="flex gap-2">
                <Icon name="clock" size={13} className="mt-0.5 shrink-0 text-ink-400" />
                <span>
                  Changing the timeout applies to the next request; in-flight streams are not cut.
                </span>
              </li>
              <li className="flex gap-2">
                <Icon name="database" size={13} className="mt-0.5 shrink-0 text-ink-400" />
                <span>
                  The store writes atomically to <code className="font-mono">bexxgate.json</code>{" "}
                  inside the data folder.
                </span>
              </li>
              <li className="flex gap-2">
                <Icon name="shield-check" size={13} className="mt-0.5 shrink-0 text-ink-400" />
                <span>
                  Rotating the encryption secret makes existing provider keys unreadable, by design.
                </span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
