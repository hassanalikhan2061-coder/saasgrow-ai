# Deploy runbook — saasgrow.ai

Do these in order. Each step has a **verify** you can run before moving on; if a verify
fails, fix it there rather than continuing, because later steps assume it passed.

Pair this with [`OWNER-SETUP.md`](OWNER-SETUP.md), which explains what each environment
variable is and where to obtain it. This document is the sequence.

---

## Order that is not negotiable

Three orderings will break the site if you get them backwards. They are called out again
at the relevant step, but they are worth reading once now.

| Do this | Before this | Why |
|---|---|---|
| Deploy the **web build carrying `PUBLIC_TURNSTILE_SITE_KEY`** | Setting `TURNSTILE_SECRET_KEY` on the api | Secret set with no widget rendering means the page sends no token and **every signup returns 400** |
| Deploy **web** | Deploying an **api** that requires a new client-sent field | The old web build does not send the field yet |
| Run **`payload migrate`** (the cms container does this on boot) | Any api deploy that reads a new column | The api will query a column that does not exist |

And one habit: **`railway status` before every `railway up`.** Railway links a project
per directory, and concurrent shells can steal each other's link. Deploying the api into
the cms service is a bad afternoon.

---

## 0. Before you start

```bash
railway login
```

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Run that twice and keep both values: one is `PAYLOAD_SECRET`, the other `CRON_SECRET`.
`PAYLOAD_SECRET` must be **identical** on the api and cms services — it signs founder
sessions, admin sessions, magic links and prescreen tickets, and if the two services
disagree every token minted by one is rejected by the other.

---

## 1. Railway project and database

If you are continuing from development, the project `saasgrow` and its Postgres already
exist. Otherwise:

```bash
railway init --name saasgrow
```

```bash
railway add --database postgres
```

**Verify** — the project has a Postgres service and nothing else yet:

```bash
railway status --json
```

> ⚠️ **The development database is not a production database.** If you developed against
> it, it contains six fictional sample tools and E2E test rows. Either point production
> at a fresh Postgres, or wipe this one and re-run the migration before launch. See
> §11 for the check.

---

## 2. CMS service

The cms owns the schema: its container runs `payload migrate` on boot, so deploying it
is how migrations reach the database.

Create the service, set its variables, and deploy:

```bash
railway add --service cms
```

Set on the **cms** service:

| Variable | Value |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (reference, don't paste a literal) |
| `PAYLOAD_SECRET` | the value from §0 |
| `PUBLIC_SITE_URL` | `https://saasgrow.ai` |
| `PUBLIC_CMS_URL` | the cms service's public domain |

```bash
railway status && railway up --service cms
```

**Verify — in the database, not in the deploy status.**

> ⚠️ `next build` typechecks every workspace package the cms imports. A type error in
> `@saasgrow/payload-config` fails the build, Railway keeps serving the **previous**
> image, and the deploy can still read as SUCCESS. Never trust the dashboard here.

```bash
pnpm --filter @saasgrow/payload-config db:status
```

You want a `payload_migrations` row for `20260812_072443_initial` with a real batch
number, and **no row whose batch is `-1`**. A `-1` marker is the dev-push artefact that
hangs the container's boot migrate; if you see one, delete that row before redeploying.

Then prove the schema is genuinely correct, including that the unique indexes enforce:

```bash
pnpm --filter @saasgrow/payload-config verify:migrations
```

---

## 3. First staff user

There is no default account. Create one against the production database:

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='<a long random password>' pnpm --filter @saasgrow/payload-config create-admin
```

**Verify** — sign in at `https://<cms-domain>/admin`, reload, and confirm you stay signed
in. Staying signed in after a reload is what proves `PAYLOAD_SECRET` is set and stable.

---

## 4. Seed the categories

Categories are referenced by every submission, so the directory needs them before it can
accept one.

```bash
pnpm --filter @saasgrow/payload-config seed
```

> This writes 20 real categories **and six fictional sample tools**. The seed refuses a
> non-local database unless `SEED_ALLOW_REMOTE=1` is set, precisely so this cannot happen
> by accident. If you want categories only, delete the six sample tools afterwards in the
> Payload admin — they are the ones with `curated: true` and `example.com` URLs.

**Verify:**

```bash
pnpm --filter @saasgrow/payload-config db:status
```

---

## 5. API service

```bash
railway add --service api
```

Set on the **api** service — see `OWNER-SETUP.md` for where each value comes from:

| Variable | Notes |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `PAYLOAD_SECRET` | identical to the cms value |
| `CRON_SECRET` | the second value from §0 |
| `WEB_ORIGIN` | `https://saasgrow.ai`, no trailing slash |
| `PUBLIC_SITE_URL` | `https://saasgrow.ai` |
| `PRESCREEN_THRESHOLD` | leave at the placeholder for now — §10 calibrates it |
| `FREE_DAILY_PER_EMAIL_CAP` | `1` |
| `FREE_DAILY_GLOBAL_CAP` | `50` |

Leave `ANTHROPIC_API_KEY`, `EMAIL_API_KEY`, `TURNSTILE_SECRET_KEY` and `GOOGLE_CLIENT_ID`
**unset** for now. The service boots without them and degrades to the documented
fallbacks, which is exactly what you want until the later steps are done.

```bash
railway status && railway up --service api
```

**Verify:**

```bash
curl -s https://<api-domain>/health
```

Expect `"database": "configured"`, and providers reporting `mock` / `log` / `no-op pass`.
Those three flip to real providers as you complete the steps below — that is your
progress indicator.

---

## 6. Media storage (Cloudflare R2)

Create an R2 bucket, then set on the **cms** service: `R2_ACCOUNT_ID`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL`.

> ⚠️ The S3 plugin is **always registered** and merely disabled when `R2_BUCKET` is
> empty. Never make its registration conditional: Payload builds the admin import map
> from the registered plugin set, and a missing client component blanks the **entire**
> admin panel including the login screen.

Redeploy the cms, then **verify** by uploading an image in the Payload admin and
confirming the served URL is on your R2 public domain rather than the cms host.

---

## 7. Email (Resend)

Add and verify the domain in Resend (DNS records go in Cloudflare), then set on the
**api** service: `EMAIL_API_KEY`, `EMAIL_FROM`.

**Verify:**

```bash
curl -s https://<api-domain>/health
```

`"email"` should now read `resend` rather than `log`. Then request a sign-in code on the
live site and confirm a real email arrives.

---

## 8. Web build (Cloudflare Pages)

Connect the repository, and set the build command and output:

- Build command: `pnpm install && pnpm --filter @saasgrow/web build`
- Output directory: `apps/web/dist`

Set these **build-time** variables — they are inlined into the client bundle, so changing
one later requires a rebuild, not a restart:

| Variable | Value |
|---|---|
| `PUBLIC_SITE_URL` | `https://saasgrow.ai` |
| `PUBLIC_API_URL` | the api service domain |
| `PUBLIC_CMS_URL` | the cms service domain |
| `PUBLIC_GOOGLE_CLIENT_ID` | leave empty for now (§9) |
| `PUBLIC_TURNSTILE_SITE_KEY` | leave empty for now (§9) |

**Verify:**

```bash
curl -sI https://saasgrow.ai/ | grep -i cache-control
```

Expect `public, max-age=0, s-maxage=300`. Then check the AEO layer is live:

```bash
curl -s https://saasgrow.ai/robots.txt | head -20
```

```bash
curl -s https://saasgrow.ai/llms.txt | head -10
```

---

## 9. Turnstile and Google — order matters

**Turnstile, in this order:**

1. Set `PUBLIC_TURNSTILE_SITE_KEY` in the **Pages** build and redeploy the web app.
2. Load `/submit` and confirm the widget renders.
3. **Only then** set `TURNSTILE_SECRET_KEY` on the **api** service.

Reversing these means the api demands a token the page is not producing, and every
signup returns 400 until the web build catches up.

**Verify** after both: complete a signup on the live site, then confirm a request with no
Turnstile token is rejected:

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<api-domain>/auth/otp/request \
  -H 'content-type: application/json' -d '{"email":"probe@example.com"}'
```

Expect `400`.

**Google:** set the same client id as `PUBLIC_GOOGLE_CLIENT_ID` (Pages build) and
`GOOGLE_CLIENT_ID` (api). Add `https://saasgrow.ai` to the OAuth client's authorised
JavaScript origins. **Verify** the button renders and completing it creates an `accounts`
row with `verified: true` and no OTP step.

---

## 10. Scorer and threshold calibration

Set `ANTHROPIC_API_KEY` on the **api** service. **Verify** `/health` reports
`"scorer": "claude"`.

> ⚠️ **`PRESCREEN_THRESHOLD` ships as a placeholder, not a calibrated value.** It is the
> one setting that cannot be sensibly defaulted, and shipping it unchanged will either
> flood the directory or reject good tools.

Calibrate it:

1. Collect 5–6 representative submissions for **this** niche — a mix of genuinely good
   SaaS growth tools and plausible junk.
2. Score each **three times**; run-to-run jitter is real, which is why the gate takes a
   median of three.
3. You will see two clusters. Set the threshold in the **middle of the gap** between
   them, and record the data you used in a comment beside the value.

**Verify:** every tool in your "good" set passes all three runs, and every tool in your
"junk" set fails all three.

---

## 11. Cron jobs

The crons run in-process on the api under Postgres advisory locks, so running more than
one api instance is safe — only one will execute each job.

**Verify** each one can be triggered by hand:

```bash
curl -s -X POST https://<api-domain>/internal/cron/badge-daily -H "x-cron-secret: $CRON_SECRET"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<api-domain>/internal/cron/badge-daily
```

The first returns a JSON summary; the second must return `401`. Repeat for
`dead-link-daily` and `index-drip-weekly`.

> These endpoints are **POST only** by design. A GET that mutates will eventually be
> fetched by an email scanner or link prefetcher — Gmail and Outlook SafeLinks follow
> every link they see — and a GET here would let a scanner unpublish listings.

---

## 12. DNS cutover

Point `saasgrow.ai` at Cloudflare Pages, and give the api and cms services their
subdomains in Railway. Update `PUBLIC_API_URL`, `PUBLIC_CMS_URL` and `WEB_ORIGIN` to the
final hostnames, then redeploy the web build (those are build-time values).

**Verify** cross-origin actually works, since web and api are different origins and the
whole session design depends on it:

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<api-domain>/auth/otp/request \
  -H 'content-type: application/json' -H 'origin: https://saasgrow.ai' \
  -d '{"email":"probe@example.com"}'
```

A CORS rejection here means `WEB_ORIGIN` does not match exactly — check for a trailing
slash.

---

## 13. Pre-launch checklist

Run through this before announcing anything.

- [ ] `payload_migrations` has no `batch: -1` row
- [ ] `verify:migrations` passes
- [ ] The six fictional sample tools are deleted, or the database was reset
- [ ] E2E test rows (`E2E Tool …`, `Junk …`, `Hardening …`, `Lifecycle …`) are gone
- [ ] `/health` reports `scorer: claude`, `email: resend`, `turnstile: enforced`
- [ ] `PRESCREEN_THRESHOLD` has been calibrated and the data recorded
- [ ] Turnstile widget renders **and** a token-less signup returns 400
- [ ] A real submission completes end to end: sign in → submit → badge → verify → live
- [ ] The published tool page shows **no score** and its outbound link is `rel="noopener"`
- [ ] A curated tool page shows its score and its outbound link carries `nofollow`
- [ ] `robots.txt`, `llms.txt` and `sitemap.xml` all return 200 with real content
- [ ] The R2 TCP proxy on Postgres is deleted if the api and cms now use the private network:
      ```bash
      railway tcp-proxy list --service Postgres
      ```

---

## Troubleshooting

**The cms deploy says SUCCESS but nothing changed.** The build failed and the old image
is still serving. Check the build log for a TypeScript error in a workspace package, and
confirm against the database rather than the dashboard.

**The cms container hangs on boot.** Look for a `batch: -1` row in `payload_migrations` —
that is the dev-push marker, and `payload migrate` is waiting for a prompt it has no
terminal to answer. Delete the row and redeploy.

**Every signup returns 400.** `TURNSTILE_SECRET_KEY` is set on the api but the deployed
web build has no `PUBLIC_TURNSTILE_SITE_KEY`. Either deploy the web build with the site
key, or unset the secret until you do.

**The admin panel is completely blank, including the login screen.** A client component
is missing from the generated import map. Confirm the cms build ran
`payload generate:importmap` before `next build`, and that no plugin was conditionally
omitted from the config.

**Sessions do not persist / tokens are rejected.** `PAYLOAD_SECRET` differs between the
api and cms services, or changed after tokens were issued.

**Adding an enum value fails in a migration.** Postgres refuses to use a value added by
`ALTER TYPE … ADD VALUE` inside the same transaction, and Payload wraps every migration
in one. Replace the type instead: cast the column to text, drop the type, recreate it
with the full value set, backfill, cast back.
