# Owner setup — saasgrow.ai

Every external account belongs to you. Nothing in this repository contains a real
credential, and the build was developed against none: with an empty `.env` the stack
boots and the whole submit flow can be exercised locally using a mock scorer and a local
email outbox.

This document is the handoff. Work top to bottom — each entry says **which service** the
variable belongs on, **where you create it**, the **exact value format**, and a
**done when** check you can run to prove it took effect.

> Status: this file grows as the build progresses. Sections marked **(phase N)** are
> filled in when that phase lands. The variable inventory below is already complete —
> `.env.example` is its machine-readable twin and the two are kept in sync.

---

## 0. Before you start

You will need accounts on:

| Service | Used for | Cost at launch |
|---|---|---|
| [Railway](https://railway.app) | Postgres, `api` service, `cms` service | Paid (hobby tier is enough) |
| [Cloudflare](https://dash.cloudflare.com) | Pages (web), R2 (media), Turnstile, DNS | Free tiers are enough |
| [Resend](https://resend.com) | Transactional email (OTP, magic links, badge notices) | Free tier is enough |
| [Google Cloud](https://console.cloud.google.com) | Google sign-in client id | Free |
| [Anthropic](https://console.anthropic.com) | Submission scorer | Pay per use |

You do **not** need all of them to go live. The graceful-degradation table in §6 says
exactly what happens when each one is absent.

---

## 1. Secrets you generate yourself

These are not issued by any provider — you create them once and paste the same value
into more than one service.

### `PAYLOAD_SECRET`
- **Services:** `api` **and** `cms` — the values must be **identical**. It signs founder
  sessions, admin sessions, magic links and prescreen tickets; if the two services
  disagree, every token minted by one is rejected by the other.
- **Create it:**
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- **Format:** 64 hex characters. No quotes, no whitespace.
- **Done when:** you can sign in to the Payload admin at `https://<cms-domain>/admin`,
  reload the page, and remain signed in.

### `CRON_SECRET`
- **Service:** `api` only.
- **Create it:** same command as above. Use a **different** value from `PAYLOAD_SECRET`.
- **Format:** 64 hex characters.
- **Done when:**
  ```bash
  curl -X POST https://<api-domain>/internal/cron/badge-daily -H "x-cron-secret: <value>"
  ```
  returns `200`, and the same call without the header returns `401`.

---

## 2. Database — Railway Postgres

### `DATABASE_URL`
- **Services:** `api` **and** `cms`, identical values.
- **Where:** Railway → your project → **New** → **Database** → **PostgreSQL**. Railway
  exposes it as `${{Postgres.DATABASE_URL}}`; reference that variable rather than
  pasting the literal string, so credential rotation propagates automatically.
- **Format:** `postgres://user:password@host:port/database`
- **Done when:** the `cms` service boots and its deploy logs show `payload migrate`
  applying migrations, and:
  ```bash
  psql "$DATABASE_URL" -c "select name, batch from payload_migrations order by id;"
  ```
  lists your migrations with **no row whose `batch` is `-1`**.

> ⚠️ **Never point a local dev server at this URL.** A dev-mode Payload performs a schema
> push that writes a `batch: -1` marker, after which the `cms` container hangs forever on
> boot waiting for a prompt it has no terminal to answer — a full outage, not a failed
> deploy. The config in `packages/payload-config/src/db.ts` refuses to push unless the
> database host is `localhost`, but do not rely on that as your only guard.

### ⚠️ The current database holds development data — reset it before launch

Development so far has run against the Postgres in the Railway project **`saasgrow`**,
reached from outside Railway through a TCP proxy. Two consequences you must action
before the site goes live:

1. **It contains six fictional tools.** The seed writes sample listings — VertexFlow,
   BeaconPilot, Northgate Analytics, Quill & Cadence, Trellis Audit, Halyard — none of
   which exist. They are `curated: true` and `status: 'approved'`, so they would appear
   as real listings. The seed normally refuses any non-local database; it was run here
   with an explicit `SEED_ALLOW_REMOTE=1` override. Before launch either wipe and
   re-migrate this database, or point production at a separate one.
2. **The TCP proxy exposes Postgres publicly.** It is password-protected and is the only
   way to reach the database from a developer machine, but once the `api` and `cms`
   services run inside Railway they use the private network and no longer need it. Delete
   the proxy at that point:
   ```bash
   railway tcp-proxy list --service Postgres
   railway tcp-proxy delete <proxy-id> --yes
   ```

The `saasgrow` project is entirely separate from `faithful-ambition`, which was left
untouched.

**Useful commands** (all read the root `.env`, none print the connection string):

```bash
pnpm --filter @saasgrow/payload-config db:status
```

```bash
pnpm --filter @saasgrow/payload-config verify:migrations
```

---

## 3. Web build — Cloudflare Pages

`PUBLIC_*` variables are **inlined into the client bundle at build time**. Changing one
requires a rebuild, not just a restart, and nothing secret may ever carry the prefix.

Set these under Pages → your project → **Settings** → **Environment variables**
(Production).

| Variable | Value | Notes |
|---|---|---|
| `PUBLIC_SITE_URL` | `https://saasgrow.ai` | No trailing slash. Drives canonicals, sitemap, JSON-LD, and the badge host string. |
| `PUBLIC_API_URL` | `https://<api-domain>` | The Railway `api` domain. |
| `PUBLIC_CMS_URL` | `https://<cms-domain>` | The Railway `cms` domain. |
| `PUBLIC_GOOGLE_CLIENT_ID` | see §5 | Empty → Google button does not render. |
| `PUBLIC_TURNSTILE_SITE_KEY` | see §5 | Empty → Turnstile widget does not render. |

**Done when:** `curl -sI https://saasgrow.ai/` returns `200` with
`cache-control: public, max-age=0, s-maxage=300`.

---

## 4. Email — Resend

### `EMAIL_API_KEY`
- **Service:** `api`.
- **Where:** Resend → **API Keys** → **Create API Key** (sending permission is enough).
- **Format:** starts with `re_`.
- **Done when:** requesting an OTP on the live site delivers a real email, and
  `GET /health` on the api reports `"email": "resend"` instead of `"log"`.

### `EMAIL_FROM`
- **Service:** `api`.
- **Where:** Resend → **Domains** → add `saasgrow.ai` and complete the DNS records
  (Cloudflare DNS, §7). Sending fails until the domain shows **Verified**.
- **Format:** `saasgrow.ai <hello@saasgrow.ai>` — display name plus angle-bracketed
  address.
- **Done when:** Resend's domain page shows Verified and a test send is not quarantined.

### `EMAIL_PROVIDER`
Leave **empty**. The provider auto-selects: `resend` when `EMAIL_API_KEY` is present,
`log` otherwise. Set it to `log` only if you want to deliberately silence outbound mail.

---

## 5. Anti-abuse and sign-in

### `ANTHROPIC_API_KEY` and `SCORER_PROVIDER`
- **Service:** `api`.
- **Where:** Anthropic Console → **API keys**. Set a monthly spend limit on the key.
- **Format:** starts with `sk-ant-`.
- **`SCORER_PROVIDER`:** leave empty to auto-select. Set to `mock` to force the
  deterministic scorer even with a key present — useful for load-testing the flow
  without spending money.
- **Done when:** `GET /health` reports `"scorer": "claude"`, and a submission produces a
  non-seeded `ai_score` in the `tools` row.

### `PRESCREEN_THRESHOLD` — **must be calibrated before launch**
- **Service:** `api`. The committed value is a placeholder, **not** a calibrated
  threshold, and shipping it unchanged will either flood the directory or reject good
  tools.
- **How to calibrate:** collect 5–6 representative submissions for *this* niche — a
  mix of genuinely good SaaS growth tools and plausible junk. Score each one **three
  times** (run-to-run jitter is real). You will see two clusters. Set the threshold in
  the **middle of the gap** between them, and record the calibration data in a comment
  next to the value.
- **Format:** integer, 0–100.
- **Done when:** every tool in your "good" set passes on all three runs, and every tool
  in your "junk" set fails on all three.

### `GOOGLE_CLIENT_ID` / `PUBLIC_GOOGLE_CLIENT_ID`
- **Services:** `api` (as `GOOGLE_CLIENT_ID`) and the **web build** (as
  `PUBLIC_GOOGLE_CLIENT_ID`) — the **same value** in both. The api uses it to check the
  `aud` claim on the credential; the web build uses it to render the button.
- **Where:** Google Cloud Console → **APIs & Services** → **Credentials** → **Create
  credentials** → **OAuth client ID** → *Web application*. Add `https://saasgrow.ai` to
  **Authorized JavaScript origins**.
- **Format:** ends in `.apps.googleusercontent.com`.
- **Done when:** the Google button renders on the live site and completing it produces
  an `accounts` row with `verified: true` without an OTP step.

### `TURNSTILE_SECRET_KEY` / `PUBLIC_TURNSTILE_SITE_KEY`
- **Services:** secret on `api`, site key in the **web build**.
- **Where:** Cloudflare dashboard → **Turnstile** → **Add site** (domain
  `saasgrow.ai`). You get a site key (public) and a secret key (private).
- **Format:** site key starts `0x4AAAAAAA`; secret key starts `0x4AAAAAAA` too — do not
  mix them up.

> ⚠️ **Deploy order, permanently.** Deploy the **web build carrying the site key first**,
> confirm the widget renders, and only then set the secret on the api. The reverse order
> means the api demands a token the page is not producing, and **every signup returns
> 400** until the web build catches up.

- **Done when:** the widget is visible on the signup form, a normal signup succeeds, and
  a `POST` to the signup endpoint with no Turnstile token returns `400`.

---

## 6. What happens with nothing configured

This is the local-development contract, and also the honest answer to "what breaks if I
skip this one".

| Missing | Behaviour | Where you see it |
|---|---|---|
| `ANTHROPIC_API_KEY` | Scorer uses a deterministic mock: seeded scores, keyword-triggered hard-rejects | `GET /health` → `scorer: mock` |
| `EMAIL_API_KEY` | Each email is written as HTML to `apps/api/.outbox/` — **read your local OTP code out of that file** | `GET /health` → `email: log` |
| `TURNSTILE_SECRET_KEY` | Server-side verification is a no-op pass | `GET /health` → `turnstile: no-op pass` |
| `PUBLIC_TURNSTILE_SITE_KEY` | Widget is not rendered | Signup form has no challenge |
| `R2_BUCKET` / `R2_ACCOUNT_ID` | S3 plugin stays **registered but disabled**; uploads go to local disk | Files appear under `apps/cms/media/` |
| `PUBLIC_GOOGLE_CLIENT_ID` | Google button is not rendered; email OTP is the only path | Sign-in page shows email only |
| `CF_ACCOUNT_ID` / `CF_BROWSER_RENDER_TOKEN` | JS-render badge fallback stays inert; a raw-HTML miss is simply "not found" | Badge verify never renders JS |

---

## 7. Media storage — Cloudflare R2

All five variables go on the **cms** service. Until `R2_BUCKET` and `R2_ACCOUNT_ID` are
both set, the storage plugin stays registered but disabled and uploads land on local disk.

- **Where:** Cloudflare dashboard → **R2** → **Create bucket**. Then **Manage R2 API
  tokens** → create a token with Object Read & Write for that bucket.
- **`R2_ACCOUNT_ID`** — your Cloudflare account id (in the R2 overview URL).
- **`R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`** — from the API token you just created.
  The secret is shown once.
- **`R2_BUCKET`** — the bucket name.
- **`R2_PUBLIC_URL`** — the bucket's public base URL: either the `r2.dev` development URL
  or a custom domain you connect. **No trailing slash.**
- **Done when:** you upload an image in the Payload admin and the served URL is on your
  R2 public domain rather than the cms host.

> ⚠️ The S3 plugin is **always registered** in `packages/payload-config/src/storage.ts`
> and merely disabled by its `enabled` flag. Never make the registration itself
> conditional: Payload builds the admin import map from the registered plugin set, and a
> missing client component blanks the entire admin panel — login screen included.

DNS cutover and the full deployment sequence are in [`DEPLOY.md`](DEPLOY.md), which has a
verification command for every step.

---

## 8. Quotas

All on `api`, all safe at their defaults:

| Variable | Default | Meaning |
|---|---|---|
| `FREE_DAILY_PER_EMAIL_CAP` | `1` | Submissions per email address per UTC day |
| `FREE_DAILY_GLOBAL_CAP` | `50` | Submissions site-wide per UTC day |
| `INDEX_DRIP_BATCH` | `25` | Curated pages de-noindexed per weekly drip run |

Both caps are enforced by **counting rows**, never stored counters — a rejected
submission writes a `status: 'rejected'` row and therefore burns the day's attempt.

---

## 9. Running it locally

With an empty `.env` the whole stack boots and the entire submit flow can be exercised —
no credentials required. Only a Postgres connection is genuinely needed.

```bash
pnpm install && cp .env.example .env
```

Put a `DATABASE_URL` in `.env`, apply the schema, and load the categories:

```bash
pnpm --filter @saasgrow/cms migrate && pnpm --filter @saasgrow/payload-config seed
```

Then run all three apps — web on :4321, cms on :3000, api on :4000:

```bash
pnpm dev
```

**Reading a sign-in code locally:** with no `EMAIL_API_KEY`, emails are written as HTML
files to `apps/api/.outbox/`. Open the newest file; the six-digit code is in it. This is
the intended workflow, not a workaround.

Useful checks:

| Command | What it tells you |
|---|---|
| `curl -s localhost:4000/health` | which fallback each adapter selected |
| `pnpm --filter @saasgrow/payload-config db:status` | migrations, row counts, link-policy audit |
| `pnpm --filter @saasgrow/payload-config verify:migrations` | schema assertions inside BEGIN…ROLLBACK |
| `pnpm --filter @saasgrow/api e2e` | full submit → badge → publish flow |
| `pnpm --filter @saasgrow/api e2e:hardening` | slug de-dup, badge lifecycle, crons, admin |

> Both E2E suites need the api running, and they write rows to whichever database
> `.env` points at. Run them against a development database only.

> **A quirk worth knowing:** when these scripts are run through `pnpm --filter`, Node's
> asynchronous pipe writes can be discarded as the process exits, so a run that did all
> its work may print nothing. Redirect to a file (`> out.log 2>&1`) or run the script
> directly with `tsx` if output goes missing. Exit codes are always reliable.

---

## 10. Decisions

### Settled

- **AI crawlers — allowed.** `robots.txt` explicitly permits GPTBot, ClaudeBot, CCBot,
  Google-Extended and PerplexityBot, matching the launched.tools decision. The rule is
  driven by a single constant so reversing it is a one-line change.
- **Page scope.** Built: home, `/tools`, `/tools/[slug]`, `/categories`,
  `/categories/[slug]`, the submit flow, the maker dashboard, the admin console, plus
  **About** and **Contact** from the design handoff. Not built: the handoff's **Blog**
  (no posts collection at launch) and **Launchpad** (its launch board is built on
  upvotes and hearts, which this directory does not have).

### Still needed from you

- [ ] **`PRESCREEN_THRESHOLD`** — calibrate per §5 before launch. This is the one setting
      that cannot be sensibly defaulted.
- [ ] **Launch lever** — use the `noindex` + weekly index-drip release, or publish all
      curated pages immediately?
- [ ] **Placeholder figures.** The design handoff hardcodes "400 tools", "20 categories",
      "2,100+ makers" and "© 2026". These render from real counts where a real count
      exists; any remaining marketing figure needs your sign-off before launch.
