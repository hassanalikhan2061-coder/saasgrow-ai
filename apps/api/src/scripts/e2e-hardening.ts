import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Client } from 'pg';

import { db } from '../lib/payload';

/**
 * Hardening suite — the checklist items the happy-path E2E does not reach.
 *
 *   pnpm --filter @saasgrow/api dev            # in one terminal
 *   ADMIN_EMAIL=… ADMIN_PASSWORD=… pnpm --filter @saasgrow/api e2e:hardening
 *
 * Covers slug de-duplication, curated-import behaviour, the full badge
 * warn → grace → unpublish lifecycle (with time simulated in SQL rather than waited
 * out), the other two crons, and the admin console.
 */

const API = process.env.E2E_API_URL ?? 'http://localhost:4000';
const OUTBOX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.outbox');
const SITE_HOST = new URL(process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321').host;
const MAKER_PORT = 4601;

let passed = 0;
const failures: string[] = [];

function check(label: string, ok: boolean, detail?: string): void {
  if (ok) {
    passed += 1;
    console.log(`  ok   ${label}`);
  } else {
    failures.push(label);
    console.log(`  FAIL ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

type Res = { status: number; json: any };

async function post(p: string, body?: unknown, token?: string, headers: Record<string, string> = {}): Promise<Res> {
  const r = await fetch(API + p, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: JSON.stringify(body ?? {}),
  });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}

async function get(p: string, token?: string): Promise<Res> {
  const r = await fetch(API + p, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}

async function newestEmailFor(address: string): Promise<string> {
  const safe = address.replace(/[^a-z0-9@._-]/gi, '_');
  const files = (await readdir(OUTBOX)).filter((f) => f.includes(safe)).sort();
  const newest = files[files.length - 1];
  if (!newest) throw new Error(`no outbox file for ${address}`);
  return readFile(path.join(OUTBOX, newest), 'utf8');
}

async function signIn(address: string): Promise<string> {
  await post('/auth/otp/request', { email: address });
  await new Promise((r) => setTimeout(r, 400));
  const code = (await newestEmailFor(address)).match(/\b(\d{6})\b/)?.[1];
  const verified = await post('/auth/otp/verify', { email: address, code });
  return verified.json.token as string;
}

async function runCron(job: string): Promise<Res> {
  return post(`/internal/cron/${job}`, {}, undefined, {
    'x-cron-secret': process.env.CRON_SECRET ?? '',
  });
}

async function submitTool(
  token: string,
  overrides: Record<string, unknown>,
): Promise<{ slug: string }> {
  const submission = {
    name: 'Hardening Tool',
    url: `http://localhost:${MAKER_PORT}/`,
    tagline: 'Used by the hardening suite.',
    description: 'A submission created by the hardening suite. xx-force-pass-xx',
    category: 'analytics',
    pricing: 'free',
    ...overrides,
  };
  const pre = await post('/submit/prescreen', submission, token);
  if (!pre.json?.ticket) throw new Error(`prescreen failed: ${JSON.stringify(pre.json)}`);
  const fin = await post('/submit/finalize', { ...submission, ticket: pre.json.ticket }, token);
  if (!fin.json?.slug) throw new Error(`finalize failed: ${JSON.stringify(fin.json)}`);
  return { slug: fin.json.slug as string };
}

async function main(): Promise<void> {
  const stamp = Date.now();
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  let badgeSlug: string | null = null;
  const maker = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(
      badgeSlug
        ? `<!doctype html><html><body><a href="https://${SITE_HOST}/tools/${badgeSlug}">badge</a></body></html>`
        : '<!doctype html><html><body>no badge</body></html>',
    );
  });
  await new Promise<void>((r) => maker.listen(MAKER_PORT, () => r()));

  try {
    // ── slug de-duplication ────────────────────────────────────────────────
    console.log('\nslug de-duplication');
    const sharedName = `Duplicate Name ${stamp}`;

    const tokenA = await signIn(`dupa+${stamp}@example.com`);
    const first = await submitTool(tokenA, { name: sharedName, url: `https://example.com/a-${stamp}` });

    // Second maker, same tool name. Quota is per-email, so this needs a second account.
    const tokenB = await signIn(`dupb+${stamp}@example.com`);
    const second = await submitTool(tokenB, { name: sharedName, url: `https://example.com/b-${stamp}` });

    check('first submission gets the clean slug', !/-2$/.test(first.slug), first.slug);
    check('duplicate name is de-duplicated, not rejected', second.slug !== first.slug, `${first.slug} vs ${second.slug}`);
    check('de-duplicated slug uses the -2 suffix', second.slug === `${first.slug}-2`, second.slug);

    // ── explicit slug conflicts must ERROR, not silently rename ────────────
    console.log('\nexplicit slug conflicts');
    const payload = await db();
    let conflicted = false;
    try {
      await payload.create({
        collection: 'tools',
        data: {
          name: `Explicit ${stamp}`,
          url: `https://example.com/explicit-${stamp}`,
          // Deliberately reusing an existing slug.
          slug: first.slug,
          status: 'pending',
        } as never,
      });
    } catch {
      conflicted = true;
    }
    check('an explicitly-set duplicate slug raises rather than being renamed', conflicted);

    // ── curated import ─────────────────────────────────────────────────────
    console.log('\ncurated import');
    const curated = await payload.create({
      collection: 'tools',
      data: {
        name: `Curated ${stamp}`,
        url: 'https://example.com/curated-no-badge',
        tagline: 'An editorial import.',
        status: 'approved',
        curated: true,
        // Deliberately asking for dofollow — the hook must overrule it.
        link_rel: 'dofollow',
        badge_verified: false,
      } as never,
    });

    const curatedRow = await client.query('select link_rel, badge_verified from tools where id = $1', [curated.id]);
    check(
      'curated import is forced to nofollow even when dofollow is requested',
      curatedRow.rows[0]?.link_rel === 'nofollow',
      String(curatedRow.rows[0]?.link_rel),
    );
    check('curated import needs no badge', curatedRow.rows[0]?.badge_verified !== true);

    // ── badge lifecycle: found → missing → warn → grace → unpublish ─────────
    console.log('\nbadge lifecycle');
    const tokenC = await signIn(`life+${stamp}@example.com`);
    const life = await submitTool(tokenC, { name: `Lifecycle ${stamp}` });

    badgeSlug = life.slug;
    const verified = await post('/badge/verify', { slug: life.slug }, tokenC);
    check('listing publishes once the badge is found', verified.status === 200);

    // The maker removes the badge.
    badgeSlug = null;

    await runCron('badge-daily');
    let row = await client.query('select badge_missing_streak, badge_warned_at, status from tools where slug = $1', [life.slug]);
    check('first miss increments the streak without warning', Number(row.rows[0]?.badge_missing_streak) === 1 && !row.rows[0]?.badge_warned_at);
    check('listing stays live during the first miss', row.rows[0]?.status === 'approved');

    await runCron('badge-daily');
    row = await client.query('select badge_missing_streak, badge_warned_at, status from tools where slug = $1', [life.slug]);
    check('second miss triggers the warning', Number(row.rows[0]?.badge_missing_streak) === 2 && Boolean(row.rows[0]?.badge_warned_at));
    check('listing is still live during the grace period', row.rows[0]?.status === 'approved');

    const warnEmail = await newestEmailFor(`life+${stamp}@example.com`);
    check('a warning email was sent', /can't find your saasgrow\.ai badge|badge is missing/i.test(warnEmail));
    check('the warning email carries no score', !/\d{1,3}\s*\/\s*100|scored?\b/i.test(warnEmail));

    // Simulate the grace period elapsing rather than waiting seven days.
    await client.query(
      "update tools set badge_warned_at = now() - interval '8 days' where slug = $1",
      [life.slug],
    );

    await runCron('badge-daily');
    row = await client.query('select status, badge_verified, link_rel from tools where slug = $1', [life.slug]);
    check('past the grace period the listing is unpublished', row.rows[0]?.status === 'needs_changes', String(row.rows[0]?.status));
    check('unpublishing clears badge_verified', row.rows[0]?.badge_verified === false);
    check('the dofollow link is withdrawn with it', row.rows[0]?.link_rel === 'nofollow', String(row.rows[0]?.link_rel));

    const goneEmail = await newestEmailFor(`life+${stamp}@example.com`);
    check('an unpublished email was sent', /unpublished/i.test(goneEmail));

    // ── the listing can come back ──────────────────────────────────────────
    badgeSlug = life.slug;
    const restored = await post('/badge/verify', { slug: life.slug }, tokenC);
    check('re-verifying republishes the listing', restored.status === 200 && restored.json?.status === 'approved');
    row = await client.query('select link_rel, badge_missing_streak from tools where slug = $1', [life.slug]);
    check('dofollow is restored on re-verification', row.rows[0]?.link_rel === 'dofollow');
    check('the missing streak resets', Number(row.rows[0]?.badge_missing_streak) === 0);

    // ── other crons ────────────────────────────────────────────────────────
    console.log('\nother crons');
    const dead = await runCron('dead-link-daily');
    check('dead-link cron runs and reports', dead.status === 200 && dead.json?.ran === true, JSON.stringify(dead.json));

    await client.query("update tools set noindex = true where curated = true");
    const drip = await runCron('index-drip-weekly');
    check('index-drip runs', drip.status === 200 && drip.json?.ran === true);
    const released = await client.query('select count(*)::int as n from tools where curated = true and noindex = false');
    check('index-drip released curated pages', Number(released.rows[0]?.n) > 0, `released ${released.rows[0]?.n}`);

    // ── admin console ──────────────────────────────────────────────────────
    console.log('\nadmin console');
    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminEmail || !adminPassword) {
      console.log('  skip admin checks (ADMIN_EMAIL / ADMIN_PASSWORD not set)');
    } else {
      const bad = await post('/admin/login', { email: adminEmail, password: 'wrong-password' });
      check('admin login rejects a wrong password', bad.status === 401);

      const login = await post('/admin/login', { email: adminEmail, password: adminPassword });
      check('admin login succeeds', login.status === 200 && !!login.json?.token, JSON.stringify(login.json));

      const adminToken = login.json?.token as string;
      const stats = await get('/admin/stats', adminToken);
      check('admin stats returns counts', stats.status === 200 && typeof stats.json?.tools === 'number');
      check('admin stats includes the funnel', typeof stats.json?.funnel?.signup === 'number');

      const subs = await get('/admin/submissions', adminToken);
      check('admin submissions list works', subs.status === 200 && Array.isArray(subs.json?.submissions));
      // Staff SHOULD see scores — this is the one surface where that is correct.
      check('staff can see ai_score', subs.json?.submissions?.some((s: any) => s.ai_score !== null));

      const users = await get('/admin/users', adminToken);
      check('admin users list works', users.status === 200 && Array.isArray(users.json?.users));
      check('users carry attribution fields', users.json?.users?.some((u: any) => 'utm_medium' in u));

      // The admin token must not work as a founder session.
      const asMaker = await get('/me/tools', adminToken);
      check('admin token is rejected by the maker dashboard', asMaker.status === 401);
    }
  } finally {
    maker.close();
    await client.end();
  }

  console.log(`\n${passed}/${passed + failures.length} checks passed`);
  if (failures.length > 0) {
    console.error(`\nFAILED: ${failures.join('; ')}`);
    process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    console.error('HARDENING ERROR:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => {
    process.stdout.write('', () => process.exit(process.exitCode ?? 0));
  });
