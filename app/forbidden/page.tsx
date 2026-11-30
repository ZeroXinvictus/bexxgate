import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { RouteTrace } from "@/components/RouteTrace";

export const metadata: Metadata = { title: "Access denied" };

export default function ForbiddenPage() {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line-subtle bg-surface-card">
        <div className="shell-container flex h-14 items-center justify-between">
          <Link href="/" className="inline-flex min-h-[44px] items-center gap-2.5" aria-label="BexxGate home">
            <RouteTrace variant="mark" className="h-4 w-6" />
            <span className="font-display text-[17px] font-semibold tracking-tight text-ink-900">BexxGate</span>
          </Link>
          <Link href="/login" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[12.5px] text-ink-600 hover:text-ink-900">Sign in</Link>
        </div>
      </header>

      <main id="main" className="shell-container grid gap-8 py-14 md:py-20 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:items-center">
        <div>
          <p className="font-mono text-[12px]" style={{ color: "var(--warning-700)" }}>status 403</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-ink-900 sm:text-5xl">
            The gate is closed here.
          </h1>
          <p className="mt-4 max-w-[48ch] text-[14px] leading-relaxed text-ink-600">
            Your session is valid but this area needs a permission it does not carry, or the
            request failed an allowlist check. Client API calls return a JSON 403 with
            <code className="mx-1 rounded-xs bg-surface-inset px-1 font-mono text-[12.5px]">model_not_allowed</code>
            when a key asks for a model outside its list.
          </p>

          <ul className="mt-5 space-y-2 text-[12.5px] text-ink-600">
            <li className="flex gap-2">
              <Icon name="shield-check" size={14} className="mt-0.5 shrink-0 text-ink-400" />
              <span>Admin pages require the BexxGate session cookie.</span>
            </li>
            <li className="flex gap-2">
              <Icon name="key-round" size={14} className="mt-0.5 shrink-0 text-ink-400" />
              <span>API keys are limited by request, token, and model rules.</span>
            </li>
          </ul>

          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/login" className="btn btn-primary">
              Sign in as admin
              <Icon name="arrow-right" size={14} />
            </Link>
            <Link href="/" className="btn btn-secondary">Back to the site</Link>
          </div>
        </div>

        <div className="card overflow-hidden p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="section-label">Lane state</p>
            <span className="badge badge-warning">
              <Icon name="shield-check" size={11} />
              blocked at gate
            </span>
          </div>
          <RouteTrace />
          <p className="mt-2 border-t border-line-subtle pt-2 text-[11.5px] text-ink-500">
            The request reached the gate and stopped before any provider was contacted.
          </p>
        </div>
      </main>
    </div>
  );
}
