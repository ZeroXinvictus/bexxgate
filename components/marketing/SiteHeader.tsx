import Link from "next/link";
import { Icon } from "@/components/Icon";
import { RouteTrace } from "@/components/RouteTrace";

const nav = [
  { href: "#path", label: "Path" },
  { href: "#adapters", label: "Adapters" },
  { href: "#keys", label: "Keys" },
  { href: "#deploy", label: "Deploy" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-nav border-b border-line-subtle bg-surface-page/90 backdrop-blur-sm">
      <div className="shell-container flex h-14 items-center justify-between gap-4">
        <Link href="/" className="inline-flex min-h-[44px] items-center gap-2.5 rounded-sm" aria-label="BexxGate home">
          <span className="relative grid h-8 w-9 place-items-center rounded-sm border border-line-subtle bg-surface-card shadow-e1">
            <RouteTrace variant="mark" className="h-4 w-6" />
          </span>
          <span className="font-display text-[17px] font-semibold tracking-tight text-ink-900">
            BexxGate
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-sm px-2.5 text-[13px] text-ink-600 transition-colors duration-fast ease-out hover:bg-surface-inset hover:text-ink-900"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link href="/dashboard" className="btn btn-secondary btn-sm">
            <Icon name="layout-dashboard" size={15} />
            <span className="hidden sm:inline">Dashboard</span>
            <span className="sm:hidden">Admin</span>
          </Link>
          <Link href="/login" className="btn btn-primary btn-sm">
            Sign in
            <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      </div>
    </header>
  );
}
