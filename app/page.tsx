import Link from "next/link";
import { Icon } from "@/components/Icon";
import { RouteTrace } from "@/components/RouteTrace";
import { SiteHeader } from "@/components/marketing/SiteHeader";

const steps = [
  {
    index: "01",
    title: "The key is checked before any provider is touched",
    detail:
      "Client keys carry request, token, budget, and per-minute limits plus an optional model allowlist. A request that breaks a limit stops here, before provider credit is spent.",
    tag: "auth",
  },
  {
    index: "02",
    title: "The virtual model expands into an ordered lane list",
    detail:
      "A combo maps one name such as bexx/fast to several provider models. Priority, round-robin, and least-used decide the order. Disabled providers and cooling keys are dropped from the list.",
    tag: "route",
  },
  {
    index: "03",
    title: "The request is rewritten into the target provider dialect",
    detail:
      "OpenAI messages, tool calls, and system prompts are converted to Anthropic Messages or Gemini generateContent, including the streaming event shapes, and converted back on the way out.",
    tag: "translate",
  },
  {
    index: "04",
    title: "A 429, a 5xx, or a timeout moves to the next lane",
    detail:
      "The failed provider is put on cooldown, the next lane receives the same request, and the log records every attempt that was skipped. If no lane answers, the client receives an OpenAI-shaped error.",
    tag: "fallback",
  },
];

const adapters = [
  {
    name: "OpenAI",
    defaultBase: "api.openai.com",
    path: "/v1/chat/completions",
    stream: "native",
    tools: "native",
    system: "role message",
  },
  {
    name: "Anthropic",
    defaultBase: "api.anthropic.com",
    path: "/v1/messages",
    stream: "event stream, remapped",
    tools: "tool_use blocks",
    system: "top-level system",
  },
  {
    name: "Google Gemini",
    defaultBase: "generativelanguage.googleapis.com",
    path: "/v1beta/models/{model}",
    stream: "SSE, remapped",
    tools: "functionDeclarations",
    system: "systemInstruction",
  },
  {
    name: "Custom",
    defaultBase: "your base URL",
    path: "/v1/chat/completions",
    stream: "native",
    tools: "native",
    system: "role message",
  },
];

const deploys = [
  {
    name: "Termux",
    note: "Plain Node install, no native modules, foreground start.",
    lines: ["npm install", "npm run build", "npm start"],
  },
  {
    name: "VPS",
    note: "systemd unit plus Nginx or Caddy with proxy buffering off for SSE.",
    lines: ["systemctl enable --now bexxgate", "curl localhost:3000/api/health"],
  },
  {
    name: "Pterodactyl",
    note: "Node egg, SERVER_PORT honored, data folder kept outside the build.",
    lines: ["npm run build && npm start", "DATA_DIR=./data"],
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader />

      <main id="main">
        <section className="relative overflow-hidden border-b border-line-subtle">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(to right, var(--line-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--line-subtle) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
              maskImage: "radial-gradient(ellipse 70% 60% at 20% 0%, black, transparent)",
              opacity: 0.5,
            }}
          />
          <div className="shell-container relative grid gap-8 py-8 sm:gap-10 sm:py-12 md:py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-12 lg:py-10">
            <div data-aos="fade-up">
              <p className="mb-5 inline-flex items-center gap-2 rounded-sm border border-line-subtle bg-surface-card px-2.5 py-1 text-[11.5px] font-medium text-ink-600 shadow-e1">
                <span className="status-dot" style={{ background: "var(--success-500)" }} />
                Self-hosted. One process. One data folder.
              </p>
              <h1 className="font-display text-[32px] font-semibold leading-[1.04] tracking-tight text-ink-900 sm:text-5xl">
                One endpoint.
                <br />
                Every provider.
                <br />
                <span className="text-brand-700">A path you can read.</span>
              </h1>
              <p className="mt-5 max-w-measure text-[15px] leading-relaxed text-ink-600">
                BexxGate accepts OpenAI chat and embedding calls, picks a provider by your
                order, and moves to the next one when a rate limit or a 5xx lands. Every hop
                is written to the log: provider, model, tokens, latency, status, estimated
                cost.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link href="/login" className="btn btn-primary btn-lg">
                  Open the dashboard
                  <Icon name="arrow-right" size={15} />
                </Link>
                <a href="#path" className="btn btn-ghost btn-lg">
                  See how a request moves
                </a>
              </div>

 <dl className="mt-8 max-w-md border-t border-line-subtle text-[12.5px]">
 {[
 { label: "Chat", detail: "POST /v1/chat/completions" },
 { label: "Models", detail: "GET /v1/models" },
 { label: "Embeddings", detail: "POST /v1/embeddings" },
 { label: "Health", detail: "GET /api/health" },
 ].map((row) => (
 <div
 key={row.label}
 className="flex items-baseline justify-between gap-3 border-b border-line-subtle py-2 last:border-b-0"
 >
 <dt className="shrink-0 text-ink-500">{row.label}</dt>
 <dd className="truncate font-mono text-[11.5px] text-ink-800">{row.detail}</dd>
 </div>
 ))}
 </dl>
            </div>

            <div data-aos="fade-up" data-aos-delay="80" className="min-w-0">
              <figure className="card overflow-hidden p-4 shadow-e3 sm:p-6">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="section-label">Request trace</p>
                  <span className="badge badge-brand">
                    <Icon name="route" size={12} />
                    lane 1 of 4
                  </span>
                </div>
                <RouteTrace />
                <figcaption className="mt-3 border-t border-line-subtle pt-3 text-[11.5px] leading-relaxed text-ink-500">
                  A diagram of the actual routing rule: one gate, ordered lanes, first
                  successful answer wins.
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section id="path" className="border-b border-line-subtle py-8 sm:py-12 md:py-16">
          <div className="shell-container grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-12">
            <div className="lg:sticky lg:top-20 lg:self-start" data-aos="fade-right">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-900 sm:text-3xl">
                What happens between
                <br />
                your call and the answer
              </h2>
              <p className="mt-3 max-w-[38ch] text-[13.5px] leading-relaxed text-ink-600">
                Four checkpoints, in this order. The failure handling lives on the third and
                fourth, which is why a bad provider does not surface as a bad response.
              </p>
              <div className="mt-6 hidden items-center gap-2 text-[11.5px] text-ink-500 lg:flex">
                <Icon name="split" size={14} />
                <span>Same request object is reused across lanes.</span>
              </div>
            </div>

            <ol className="space-y-0 border-l border-line-subtle pl-0">
              {steps.map((step, i) => (
                <li
                  key={step.index}
                  className="relative grid gap-3 border-b border-line-subtle py-5 pl-6 last:border-b-0 sm:grid-cols-[52px_minmax(0,1fr)] sm:gap-5 sm:pl-8"
                  data-aos="fade-up"
                  data-aos-delay={i * 40}
                >
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-7 h-px w-4 sm:w-6"
                    style={{ background: "var(--line-strong)" }}
                  />
                  <span className="mono-num text-[12px] text-ink-400">{step.index}</span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-ink-900">{step.title}</h3>
                      <span className="badge badge-neutral font-mono text-[10.5px]">{step.tag}</span>
                    </div>
                    <p className="mt-1.5 max-w-measure text-[13px] leading-relaxed text-ink-600">
                      {step.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="adapters" className="border-b border-line-subtle bg-surface-card py-8 sm:py-12 md:py-16">
          <div className="shell-container">
            <div className="flex flex-wrap items-end justify-between gap-4" data-aos="fade-up">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-900 sm:text-3xl">
                  Four adapters, one request shape
                </h2>
                <p className="mt-2 max-w-[62ch] text-[13.5px] leading-relaxed text-ink-600">
                  Each adapter owns its endpoint, headers, and stream format. The translation
                  layer runs both directions, so a client built on the OpenAI SDK never sees
                  the difference.
                </p>
              </div>
              <span className="badge badge-info">
                <Icon name="repeat-2" size={12} />
                two-way translation
              </span>
            </div>

            <div className="mt-7 -mx-5 overflow-x-auto px-5 md:mx-0 md:px-0" role="region" aria-label="Provider adapter support matrix" tabIndex={0}>
              <table className="data-table min-w-[680px]">
                <caption className="sr-only">Provider adapter support matrix</caption>
                <thead>
                  <tr>
                    <th scope="col">Provider</th>
                    <th scope="col">Upstream path</th>
                    <th scope="col">Streaming</th>
                    <th scope="col">Tool calls</th>
                    <th scope="col">System prompt</th>
                  </tr>
                </thead>
                <tbody>
                  {adapters.map((a) => (
                    <tr key={a.name}>
                      <th scope="row" className="px-3 py-3 text-left font-normal">
                        <span className="block text-[13px] font-medium text-ink-900">{a.name}</span>
                        <span className="block font-mono text-[11px] text-ink-400">{a.defaultBase}</span>
                      </th>
                      <td className="font-mono text-[12px] text-ink-700">{a.path}</td>
                      <td>
                        <span className="badge badge-success">{a.stream}</span>
                      </td>
                      <td className="text-[12.5px] text-ink-600">{a.tools}</td>
                      <td className="text-[12.5px] text-ink-600">{a.system}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="keys" className="border-b border-line-subtle py-8 sm:py-12 md:py-16">
          <div className="shell-container grid gap-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:gap-12">
            <div data-aos="fade-up">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-900 sm:text-3xl">
                Client keys with limits that are enforced before the upstream call
              </h2>
              <ul className="mt-5 space-y-3">
                {[
                  "Request, token, and monthly budget caps per key.",
                  "Per-minute request limit with a rolling minute window.",
                  "Optional model allowlist, checked against the combo name.",
                  "Revoke instantly; the key stops working on the next request.",
                  "Provider keys are stored with AES-256-GCM and never returned to the browser.",
                ].map((item) => (
                  <li key={item} className="flex gap-3 text-[13.5px] leading-relaxed text-ink-700">
                    <Icon name="check" size={15} className="mt-1 text-brand-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="min-w-0" data-aos="fade-up" data-aos-delay="60">
              <div className="card overflow-hidden">
                <div className="flex items-center justify-between border-b border-line-subtle bg-surface-inset px-4 py-2.5">
                  <span className="font-mono text-[11.5px] text-ink-600">call from any OpenAI client</span>
                  <span className="badge badge-neutral font-mono text-[10.5px]">bash</span>
                </div>
                <pre className="overflow-x-auto p-4 text-[12px] leading-relaxed text-ink-700" tabIndex={0} aria-label="Example curl request">
                  <code>{`curl $BEXX_URL/v1/chat/completions \\
  -H "Authorization: Bearer $BEXX_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "bexx/fast",
    "stream": true,
    "messages": [
      {"role": "system", "content": "Answer in one sentence."},
      {"role": "user", "content": "Why did lane 2 get skipped?"}
    ]
  }'`}</code>
                </pre>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-ink-500">
                The response is an OpenAI chunk stream. The log entry records which lane
                answered and how many were skipped.
              </p>
            </div>
          </div>
        </section>

        <section id="deploy" className="py-8 sm:py-12 md:py-16">
          <div className="shell-container">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-900 sm:text-3xl" data-aos="fade-up">
              Three targets, tested in this order
            </h2>
            <p className="mt-2 max-w-[64ch] text-[13.5px] leading-relaxed text-ink-600" data-aos="fade-up">
              No native compilation at install time, so the same build runs on a phone, a VPS,
              and a game panel.
            </p>

            <div className="mt-7 overflow-hidden rounded-lg border border-line-subtle">
              {deploys.map((d, i) => (
                <div
                  key={d.name}
                  className={`grid gap-3 bg-surface-card p-4 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center sm:p-5 ${
                    i > 0 ? "border-t border-line-subtle" : ""
                  }`}
                  data-aos="fade-up"
                  data-aos-delay={i * 40}
                >
                  <div>
                    <p className="font-display text-[15px] font-semibold text-ink-900">{d.name}</p>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-ink-500">{d.note}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {d.lines.map((line) => (
                      <code
                        key={line}
                        className="rounded-sm border border-line-subtle bg-surface-inset px-2 py-1 font-mono text-[11.5px] text-ink-700"
                      >
                        {line}
                      </code>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3" data-aos="fade-up">
              <Link href="/login" className="btn btn-secondary">
                Sign in to add a provider
                <Icon name="arrow-right" size={14} />
              </Link>
              <a href="/api/health" className="inline-flex min-h-[44px] items-center text-[12.5px] text-brand-700 underline decoration-brand-300 underline-offset-4 hover:decoration-brand-600">
                Inspect /api/health
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line-subtle bg-surface-card">
        <div className="shell-container flex flex-col gap-3 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-[12px] text-ink-500">
            <RouteTrace variant="mark" className="h-4 w-6" />
            <span>BexxGate, self-hosted AI gateway.</span>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-ink-600">
            <Link href="/login" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center hover:text-ink-900">Sign in</Link>
            <Link href="/dashboard" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center hover:text-ink-900">Dashboard</Link>
            <a href="/api/health" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center hover:text-ink-900">Health</a>
            <span className="font-mono text-[11px] text-ink-400">v1.0.0</span>
          </nav>
        </div>
      </footer>
    </div>
  );
}
