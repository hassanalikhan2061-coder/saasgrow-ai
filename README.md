# saasgrow.ai

A curated directory of SaaS growth tools. Founders discover tools; makers submit their
own and earn a dofollow link by embedding and verifying a badge.

Sister site to launched.tools, sharing its architecture.

## Layout

```
apps/
  web/   Astro 5 SSR (Cloudflare Pages) — public site, submit flow, dashboard, admin console
  api/   Express on tsx (Railway) — auth, prescreen, badge verification, crons
  cms/   Payload CMS 3 on Next 15 (Railway) — editorial admin over Postgres
packages/
  payload-config/  collections, hand-written SQL migrations, access helpers
  adapters/        scorer (claude + mock) · email (resend + log) · screenshot
  notifications/   transactional templates + HMAC token signing
```

Packages are consumed **from source** — their `exports` point at `.ts` files. There is no
build or publish step for them, so a type error in a package fails its consumers' builds
directly.

## Requirements

- Node 20+ (developed on 22)
- pnpm 10
- PostgreSQL 14+ reachable on `localhost` (needed for `cms` and, from phase 3, `api`)

## Getting started

```bash
pnpm install
cp .env.example .env
pnpm dev
```

`pnpm dev` runs all three apps: web on :4321, cms on :3000, api on :4000.

**No credentials are required.** With an empty `.env` the stack boots and degrades
gracefully at every external boundary:

| Missing credential | What runs instead |
|---|---|
| `ANTHROPIC_API_KEY` | deterministic mock scorer |
| `EMAIL_API_KEY` | log provider — emails written as HTML to `apps/api/.outbox/` |
| `TURNSTILE_SECRET_KEY` | server-side verification passes through |
| `R2_*` | S3 plugin registered but disabled; uploads to local disk |
| `PUBLIC_GOOGLE_CLIENT_ID` | Google button not rendered; email OTP only |

Confirm which fallbacks are active at any time:

```bash
curl -s http://localhost:4000/health
```

To read a local OTP code, open the newest file in `apps/api/.outbox/`.

## Documentation

- [`docs/OWNER-SETUP.md`](docs/OWNER-SETUP.md) — every environment variable: which
  service owns it, where to create it, its exact format, and how to prove it took effect.
- `docs/DEPLOY.md` — ordered deployment runbook *(phase 5)*.
- [`design_handoff_saasgrow_directory/`](design_handoff_saasgrow_directory/) — the visual
  spec. Prototypes, not production code; tokens are transcribed into
  `apps/web/src/styles/tokens.css`.

## Conventions

- ESM everywhere, TypeScript everywhere, `type: "module"` in every package.
- All configuration through environment variables. Never hardcode a credential, and
  never make a `PUBLIC_*` variable carry a secret.
- Counts that matter — quotas, funnel steps, badge state — derive from rows and unique
  indexes, never from stored counters or client-side caches.
- Mutations are `POST` only. Email and link scanners follow every `GET` they are sent.
- No per-tool score is ever shown to a free submitter: not on their page, not in the
  dashboard, not in any email.
