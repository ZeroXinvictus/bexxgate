"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useLocale } from "@/components/i18n/LocaleProvider";

export interface NavItem {
  href: string;
  label: string;
  navKey: string;
  icon: string;
  description: string;
}

export const primaryNav: NavItem[] = [
  { href: "/dashboard", label: "Overview", navKey: "nav.overview", icon: "layout-dashboard", description: "Traffic, latency, errors" },
  { href: "/dashboard/providers", label: "Providers", navKey: "nav.providers", icon: "server", description: "Upstream accounts" },
  { href: "/dashboard/combos", label: "Combos", navKey: "nav.combos", icon: "route", description: "Virtual models" },
  { href: "/dashboard/keys", label: "API keys", navKey: "nav.keys", icon: "key-round", description: "Client access" },
 { href: "/dashboard/media", label: "Media", navKey: "nav.media", icon: "image", description: "Images and audio" },
 { href: "/dashboard/prompts", label: "Prompts", navKey: "nav.prompts", icon: "file-text", description: "System instructions" },
 { href: "/dashboard/proxies", label: "Proxies", navKey: "nav.proxies", icon: "network", description: "Outbound pools" },
  { href: "/dashboard/logs", label: "Logs", navKey: "nav.logs", icon: "scroll-text", description: "Request history" },
  { href: "/dashboard/console", label: "Console", navKey: "nav.console", icon: "terminal", description: "Live log stream" },
  { href: "/dashboard/playground", label: "Playground", navKey: "nav.playground", icon: "terminal", description: "Send a test call" },
 { href: "/dashboard/tools", label: "CLI tools", navKey: "nav.tools", icon: "terminal", description: "Client configs" },
];

export const systemNav: NavItem[] = [
  { href: "/dashboard/settings", label: "Settings", navKey: "nav.settings", icon: "sliders-horizontal", description: "Retention and defaults" },
 { href: "/dashboard/settings?tab=backup", label: "Backup", navKey: "nav.backup", icon: "database", description: "Snapshots and restore" },
];

const iconMap: Record<string, string> = {
  "layout-dashboard": "layout-dashboard",
  server: "server",
  route: "route",
  "key-round": "key-round",
  "scroll-text": "scroll-text",
  terminal: "terminal",
  "sliders-horizontal": "sliders-horizontal",
 image: "image",
 "file-text": "file-text",
 network: "network",
 database: "database",
};

export function NavList({
  items,
  onNavigate,
  compact,
}: {
  items: NavItem[];
  onNavigate?: () => void;
  compact?: boolean;
}) {
  const pathname = usePathname();
 const searchParams = useSearchParams();
 const currentTab = searchParams.get("tab");
  const { t } = useLocale();

  return (
    <ul role="list" className="space-y-0.5">
      {items.map((item) => {
        const [basePath, query] = item.href.split("?");
 const itemTab = query ? new URLSearchParams(query).get("tab") : null;
 const active =
 item.href === "/dashboard"
 ? pathname === "/dashboard"
 : itemTab
 ? pathname === basePath && currentTab === itemTab
 : pathname === basePath || pathname.startsWith(basePath + "/");
 return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={[
                "group flex min-h-[44px] items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition-colors duration-fast ease-out lg:min-h-[40px]",
                active
                  ? "bg-surface-card font-medium text-ink-900 shadow-e1"
                  : "text-ink-600 hover:bg-surface-card/70 hover:text-ink-900",
              ].join(" ")}
            >
              <Icon
                name={iconMap[item.icon] || item.icon}
                size={16}
                className={active ? "text-brand-600" : "text-ink-400 group-hover:text-ink-600"}
              />
              <span className="truncate">{t(item.navKey)}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="ml-auto h-1.5 w-1.5 rounded-full"
                  style={{ background: "var(--brand-600)" }}
                />
              )}
            </Link>
            {!compact && (
              <p className="ml-[30px] hidden pb-1 text-[10.5px] leading-tight text-ink-400 lg:block">
                {item.description}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
