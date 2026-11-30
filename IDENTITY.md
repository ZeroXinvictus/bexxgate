# BexxGate Identity

## What it is

A self-hosted OpenAI-compatible router that accepts one stable endpoint and fans
out across provider accounts. It is a gateway, not a model: no weights, no
billing, no queue of GPU jobs. One process, one data folder, no external
database.

## Design decisions

### 1. One endpoint, many lanes
Options considered:
- (a) Separate endpoint per provider (`/openai`, `/anthropic`). Rejected:
  the client would have to know which upstream it wants, which is the very
  problem the router should hide.
- (b) A virtual model name that expands into an ordered provider list
  ("combo"). Chosen: this is what the signature diagram illustrates and it
  is the mental model the admin console teaches.
- (c) A load-balancer style where all lanes are tried in parallel. Rejected:
  wastes tokens when lane 1 is healthy; parallelism adds no value for a
  single prompt.

Chosen: combo + priority, with round-robin and least-used as optional
strategies. The first successful lane answers.

### 2. Two-way translation
Options:
- (a) Pass-through only: the client must already speak the provider dialect.
  Rejected: the whole point is that an OpenAI-shaped client can call any
  upstream.
- (b) One-way translation (OpenAI-in, provider-out). Chosen as the minimum.
- (c) Full two-way: provider-in, OpenAI-out for streaming chunks, tool calls,
  and system prompts. Chosen and shipped.

Chosen: (c). The `lib/translate` module owns both directions; `lib/providers/send`
drives the fetch.

### 3. Storage
Options:
- (a) SQLite. Rejected for Termux/Pterodactyl: native deps, file locking
  quirks, migration burden.
- (b) A JSON file with atomic rename writes plus a lock file. Chosen:
  trivially portable, readable, and the state is small enough (thousands of
  log rows) that a single write-then-rename is fast enough.
- (c) An in-memory Map with periodic flush. Rejected: crash loses state.

Chosen: (b). `lib/store/json-store.ts` does `write tmp -> fsync -> rename`.
`withFileLock` serialises concurrent writes.

### 4. Encryption
Provider API keys are encrypted at rest with AES-256-GCM. The key is
derived from `BEXX_ENCRYPTION_SECRET` (env var) or a generated `secret.key`
file in the data folder. Client API keys are stored in the open (they are
the secret the client already knows), but the admin console only ever shows
a mask.

### 5. Visual direction
Soft blue-white, no dark mode, no purple, no emoji. Two type families:
Bricolage Grotesque for display, IBM Plex Sans for body, IBM Plex Mono for
tabular numbers and code. Design tokens live in `app/tokens.css`; Tailwind
utilities map to those CSS variables so components never hardcode a value.

## Signature element: the route trace

The hero diagram (`components/RouteTrace.tsx`) is the signature. It renders
the actual routing rule, not a metaphor: one gate, four provider lanes in
order, and the first lane that answers gets a green dot. The other lanes
stay grey and are explicitly labelled "idle" so the reader sees that
fallback is about *skipping*, not about retrying everything. The diagram
has two variants: a compact vertical stack for mobile and a horizontal trace
for desktop. The animation is a subtle dashed-line crawl along the active
lane's connector, disabled under `prefers-reduced-motion`.

The same trace appears in the 404 and 403 pages, where every lane is grey
and the note reads "no match" or "blocked at gate". This makes the routing
rule the visual identity of the product, not just an illustration.

## Folder layout

```
app/            Next.js App Router
lib/
  providers/    adapters, fetch, SSE transform, connection test
  router/       plan, cooldown, round-robin, least-used
  translate/    OpenAI <-> Anthropic/Gemini, both directions
  store/        JSON store, atomic write, lock, in-memory cache
  auth/         admin JWT, client key checks, rate limiting
  gateway/      execute loop, embeddings, request logging
  pricing/      local model price table, cost estimate
  stats/        chart buckets, percentiles, log filters
  errors.ts     OpenAI error shape helpers
  config.ts     env, data dir, port, secrets
  encrypt.ts    AES-256-GCM for provider keys
components/
  dashboard/    sidebar, mobile nav, KPI, charts, forms, dialogs
  marketing/    site header
  ui/           dialog, copy button
  Icon.tsx      offline icon renderer
  RouteTrace.tsx  signature diagram
  AosProvider.tsx  scroll reveal
scripts/
  build-icons.mjs   offline icon bundler
  mock-provider.mjs  mock provider for tests
  verify.mjs        end-to-end API checks
  seed-demo.mjs     labelled demo log rows
  visual-audit.mjs  overflow, console, axe, touch targets, focus
```
