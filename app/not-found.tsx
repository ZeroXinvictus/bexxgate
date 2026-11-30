import Link from "next/link";
import { Icon } from "@/components/Icon";
import { RouteTrace } from "@/components/RouteTrace";

export default function NotFound() {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line-subtle bg-surface-card">
        <div className="shell-container flex h-14 items-center justify-between">
          <Link href="/" className="inline-flex min-h-[44px] items-center gap-2.5" aria-label="BexxGate home">
            <RouteTrace variant="mark" className="h-4 w-6" />
            <span className="font-display text-[17px] font-semibold tracking-tight text-ink-900">BexxGate</span>
          </Link>
          <Link href="/dashboard" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[12.5px] text-ink-600 hover:text-ink-900">Dashboard</Link>
        </div>
      </header>

      <main id="main" className="shell-container grid gap-8 py-14 md:py-20 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:items-center">
        <div>
          <p className="font-mono text-[12px] text-brand-700">status 404</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-ink-900 sm:text-5xl">
            This path has no lane.
          </h1>
          <p className="mt-4 max-w-[46ch] text-[14px] leading-relaxed text-ink-600">
            The address you opened is not a page in this build. If you expected an API response,
            note that every endpoint under <code className="rounded-xs bg-surface-inset px-1 font-mono text-[12.5px]">/v1</code> returns
            JSON, so a browser HTML 404 means the path itself is wrong.
          </p>

          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/" className="btn btn-primary">
              Back to the site
              <Icon name="arrow-right" size={14} />
            </Link>
            <Link href="/dashboard" className="btn btn-secondary">
              <Icon name="layout-dashboard" size={14} />
              Open dashboard
            </Link>
            <a href="/api/health" className="btn btn-ghost">
              <Icon name="activity" size={14} />
              Health check
            </a>
          </div>

          <dl className="mt-8 grid gap-2 border-t border-line-subtle pt-4 text-[11.5px] sm:grid-cols-3">
            <div>
              <dt className="text-ink-500">Known API paths</dt>
              <dd className="font-mono text-ink-700">/v1/chat/completions</dd>
            </div>
            <div>
              <dt className="text-ink-500"> </dt>
              <dd className="font-mono text-ink-700">/v1/models</dd>
            </div>
            <div>
              <dt className="text-ink-500"> </dt>
              <dd className="font-mono text-ink-700">/v1/embeddings</dd>
            </div>
          </dl>
        </div>

        <div className="card overflow-hidden p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="section-label">Routing diagram</p>
            <span className="badge badge-danger">
              <Icon name="circle-x" size={11} />
              no match
            </span>
          </div>
          <RouteTrace />
          <p className="mt-2 border-t border-line-subtle pt-2 text-[11.5px] text-ink-500">
            Every lane stayed idle because the request never resolved to a route.
          </p>
        </div>
      </main>
    </div>
  );
}
