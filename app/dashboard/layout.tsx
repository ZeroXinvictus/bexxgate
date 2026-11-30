import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { verifySession } from "@/lib/auth/session";
import { loadState } from "@/lib/store/store";
import { getServerT } from "@/lib/i18n/server";
import { Icon } from "@/components/Icon";
import { RouteTrace } from "@/components/RouteTrace";
import { NavList, primaryNav, systemNav } from "@/components/dashboard/NavList";
import { MobileNav } from "@/components/dashboard/MobileNav";
import { SignOutButton } from "@/components/dashboard/SignOutButton";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { IdleGuard } from "@/components/dashboard/IdleGuard";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession(cookies().toString());
  if (!session) redirect("/login?next=/dashboard");

  const state = await loadState();
  const { t } = await getServerT();
  const cooling = state.providers.filter((p) => p.cooldownUntil > Date.now()).length;
  const enabledProviders = state.providers.filter((p) => p.enabled).length;

  return (
    <div
 className="grid min-h-dvh grid-cols-1 lg:grid-cols-shell lg:grid-rows-[var(--header-h)_1fr]"
 data-density={state.settings.uiDensity}
 data-motion={state.settings.reduceMotion ? "reduced" : "full"}
 >
      <aside
        className="hidden border-r border-line-subtle bg-surface-nav lg:row-span-full lg:flex lg:flex-col"
        aria-label="Dashboard navigation"
      >
        <div className="flex h-[58px] items-center gap-2.5 border-b border-line-subtle px-4">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2.5 rounded-sm"
            aria-label={t("nav.home")}
          >
            <RouteTrace variant="mark" className="h-4 w-6" />
            <span className="font-display text-[16px] font-semibold tracking-tight text-ink-900">
              BexxGate
            </span>
          </Link>
          <span className="ml-auto rounded-xs border border-line-subtle bg-surface-card px-1.5 py-0.5 font-mono text-[10px] text-ink-500">
            admin
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Primary">
          <p className="section-label mb-2 px-2.5">{t("nav.operate")}</p>
          <NavList items={primaryNav} compact={!state.settings.showNavDescriptions} />
          <p className="section-label mb-2 mt-5 px-2.5">{t("nav.system")}</p>
          <NavList items={systemNav} compact={!state.settings.showNavDescriptions} />
        </nav>

        <div className="border-t border-line-subtle p-3">
          <div className="mb-2 rounded-md border border-line-subtle bg-surface-card p-2.5 shadow-e1">
            <p className="flex items-center gap-2 text-[11.5px] font-medium text-ink-700">
              <span
                className="status-dot"
                style={{ background: cooling > 0 ? "var(--warning-500)" : "var(--success-500)" }}
              />
              <span>
                {cooling > 0
                  ? `${cooling} ${t("overview.providers_cooling")}`
                  : t("overview.all_lanes_nominal")}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-ink-500">
              {enabledProviders} / {state.providers.length} {t("nav.providers")}
            </p>
          </div>
          <div className="flex items-center justify-between gap-1">
            <p className="min-w-0 truncate px-1 text-[11.5px] text-ink-500">{session.user}</p>
            <SignOutButton compact />
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-nav flex h-[58px] items-center gap-2 border-b border-line-subtle bg-surface-page/95 px-3 backdrop-blur-sm md:px-5 lg:col-start-2">
        <MobileNav cooling={cooling} enabledProviders={enabledProviders} />
        <div className="flex min-w-0 items-center gap-2">
          <Icon name="panel-left" size={15} className="hidden text-ink-400 lg:block" />
          <span className="hidden text-[12px] text-ink-400 lg:inline">{t("nav.console")}</span>
          <span className="hidden text-[12px] text-ink-300 lg:inline">/</span>
          <span className="truncate text-[13px] font-medium text-ink-800">
            {t("nav.admin_workspace")}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <LocaleSwitcher compact />
          <Link
            href="/dashboard/playground"
            className="btn btn-ghost btn-sm"
            aria-label="Open playground"
          >
            <Icon name="terminal" size={15} />
            <span className="hidden sm:inline">{t("nav.playground")}</span>
          </Link>
          <Link href="/" className="btn btn-ghost btn-sm" aria-label="Back to public site">
            <Icon name="external-link" size={15} />
          </Link>
          <div className="lg:hidden">
            <SignOutButton compact />
          </div>
        </div>
      </header>

      <main id="main" className="min-w-0 px-4 py-5 md:px-6 md:py-6 lg:col-start-2">
        <div className="mx-auto w-full max-w-shell">{children}</div>
      </main>
 <IdleGuard timeoutMinutes={state.settings.idleTimeoutMinutes} />
    </div>
  );
}
