# BexxGate

A self-hosted OpenAI-compatible AI router. One endpoint in, several provider
accounts out. No native modules, no database: one Node process and one JSON
data folder.

## What you get

- OpenAI-shaped gateway: `POST /v1/chat/completions` (SSE and non-streaming),
  `GET /v1/models`, `POST /v1/embeddings`, `GET /api/health`.
- Adapters for OpenAI, Anthropic, Google Gemini, and any custom
  OpenAI-compatible endpoint, with two-way translation of chat, streaming
  chunks, tool calls, and system prompts.
- Combos: a virtual model name expands into an ordered lane list. Priority,
  round-robin, and least-used strategies. Cooldown on 429, 5xx, timeout, and
  401/403.
- Client API keys with request, token, and budget caps, a rolling per-minute
  limit, and a model allowlist. Provider keys are AES-256-GCM encrypted at
  rest.
- Request log with provider, model, tokens, latency, status, and estimated
  cost. Configurable retention.
- A soft blue-and-white admin dashboard: overview with usage and latency
  charts, providers, combos, API keys, logs, playground, and settings.

## Quick start

```sh
npm install
npm run build
npm start
```

The server binds `0.0.0.0:${PORT:-3000}`. Open `http://localhost:3000`,
sign in with `admin` / `admin` (or your `ADMIN_USER` / `ADMIN_PASSWORD`),
add a provider, create a combo, create a key, and call:

```sh
curl http://localhost:3000/v1/chat/completions \
  -H "Authorization: Bearer $BEXX_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"bexx/fast","stream":true,"messages":[{"role":"user","content":"hi"}]}'
```

## Configuration

See `.env.example`. The minimum you should change is `ADMIN_PASSWORD` and
`BEXX_ENCRYPTION_SECRET`. Everything else is optional.

## Local testing without real provider keys

```sh
node scripts/mock-provider.mjs &          # listens on 8801, OpenAI shape
node scripts/mock-provider.mjs & MOCK_PORT=8802 MOCK_MODE=429   # always 429
node scripts/mock-provider.mjs & MOCK_PORT=8803 MOCK_MODE=500   # always 500
node scripts/mock-provider.mjs & MOCK_PORT=8804 MOCK_SHAPE=anthropic
node scripts/mock-provider.mjs & MOCK_PORT=8805 MOCK_SHAPE=gemini
```

Then add these as providers in the dashboard, create combos, and verify:

```sh
BASE_URL=http://127.0.0.1:3000 node scripts/verify.mjs
```

`verify.mjs` exercises the health check, JSON 404/405/401/400 error paths,
admin session, provider CRUD and connection test, combos, client keys,
streaming, 429 and 5xx fallback, tool calls, embeddings, allowlist
rejection, rate limiting, revoked keys, log recording, stats, settings, and
playground.

### Demo data

The dashboard ships empty. To fill it with labelled sample rows for
inspection:

```sh
npm run seed:demo     # 540 rows over 7 days, marked demo: true
npm run clear:demo    # removes them
```

## Deployment

- `deploy/README-termux.md` — phone or small Linux box, foreground start.
- `deploy/README-vps.md` — systemd unit plus Nginx and Caddy examples, with
  `proxy_buffering off` for SSE.
- `deploy/README-pterodactyl.md` — Node egg JSON, `SERVER_PORT` honored.

## Project layout

See `IDENTITY.md` for the routing rule, the storage choice, and the signature
element (the route trace).

## Scripts

| Command             | What it does                                        |
| ------------------- | --------------------------------------------------- |
| `npm run dev`       | Next dev server, host 0.0.0.0, port from env        |
| `npm run build`     | Production build                                    |
| `npm start`         | Production server, host 0.0.0.0, port from env      |
| `npm run lint`      | ESLint via `next lint`                              |
| `npm run verify`    | End-to-end API checks against a running server      |
| `npm run mock`      | Start the mock provider                             |
| `npm run seed:demo` | Add labelled sample log rows                         |
| `npm run clear:demo`| Remove sample log rows                               |
| `npm run icons`     | Regenerate the offline icon bundle                   |

## Notes

- All API endpoints under `/v1` and `/api` return JSON, including 404, 405,
  401, 400, and 500. Errors follow the OpenAI error shape.
- The admin dashboard is a session-cookie protected SPA. Client traffic
  keeps flowing even when nobody is signed in.
- `next build` uses `next/font/google`, so a fully offline build will fail
  unless the fonts are cached. A network connection is required at build
  time.
