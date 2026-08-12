import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Client } from 'pg';

import { htmlContainsBadge } from '../lib/badge';

/**
 * End-to-end suite against a RUNNING api and a real database.
 *
 *   pnpm --filter @saasgrow/api dev      # in one terminal
 *   pnpm --filter @saasgrow/api e2e      # in another
 *
 * Runs with zero credentials: the mock scorer provides deterministic verdicts via its
 * force-pass / force-reject hooks, and the log email provider writes OTP codes to the
 * local outbox, which this suite reads exactly as a developer would.
 *
 * It spins up a throwaway HTTP server to play the part of a maker's website, so the
 * badge success path — the thing that actually earns a dofollow link — is exercised for
 * real rather than mocked.
 */

const API = process.env.E2E_API_URL ?? 'http://localhost:4000';
const OUTBOX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.outbox');
const SITE_HOST = new URL(process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321').host;
const MAKER_PORT = 4599;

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

async function post(pathname: string, body?: unknown, token?: string, headers: Record<string, string> = {}): Promise<Res> {
  const response = await fetch(API + pathname, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: JSON.stringify(body ?? {}),
  });
  let json: any = null;
  try { json = await response.json(); } catch { /* empty body */ }
  return { status: response.status, json };
}

async function get(pathname: string, token?: string): Promise<Res> {
  const response = await fetch(API + pathname, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  let json: any = null;
  try { json = await response.json(); } catch { /* empty body */ }
  return { status: response.status, json };
}

/** The log provider sanitises the recipient into the filename; match that here. */
async function newestEmailFor(address: string): Promise<string> {
  const safe = address.replace(/[^a-z0-9@._-]/gi, '_');
  const files = (await readdir(OUTBOX)).filter((f) => f.includes(safe)).sort();
  const newest = files[files.length - 1];
  if (!newest) throw new Error(`no outbox file for ${address}`);
  return readFile(path.join(OUTBOX, newest), 'utf8');
}

async function signIn(address: string): Promise<{ token: string; code: string }> {
  const requested = await post('/auth/otp/request', { email: address, signup_source: 'e2e' });
  if (requested.status !== 200) throw new Error(`otp request: ${requested.status}`);

  await new Promise((r) => setTimeout(r, 400));
  const code = (await newestEmailFor(address)).match(/\b(\d{6})\b/)?.[1];
  if (!code) throw new Error('no OTP in outbox');

  const verified = await post('/auth/otp/verify', { email: address, code });
  if (verified.status !== 200) throw new Error(`otp verify: ${JSON.stringify(verified.json)}`);

  return { token: verified.json.token as string, code };
}

async function main(): Promise<void> {
  const stamp = Date.now();

  console.log('\nbadge matching (unit)');
  const anchored = `<a href="https://${SITE_HOST}/tools/acme-2">x</a>`;
  check('a badge for acme-2 does NOT verify acme', !htmlContainsBadge(anchored, SITE_HOST, 'acme'));
  check('a badge for acme-2 verifies acme-2', htmlContainsBadge(anchored, SITE_HOST, 'acme-2'));
  check('a trailing slash still matches', htmlContainsBadge(`https://${SITE_HOST}/tools/acme/`, SITE_HOST, 'acme'));
  check('another host does not match', !htmlContainsBadge('https://evil.example/tools/acme', SITE_HOST, 'acme'));

  console.log('\nauth: email OTP');
  const makerEmail = `maker+${stamp}@example.com`;
  const { token, code } = await signIn(makerEmail);
  check('OTP read out of the local outbox', /^\d{6}$/.test(code));
  check('OTP verify returns a session token', token.includes('.'));
  check('OTP is single-use', (await post('/auth/otp/verify', { email: makerEmail, code })).status === 400);

  console.log('\nauth: token separation');
  check('founder token rejected by an admin endpoint', (await get('/admin/stats', token)).status === 401);
  check('unauthenticated dashboard rejected', (await get('/me/tools')).status === 401);

  console.log('\nsubmit: reject path');
  const junkEmail = `junk+${stamp}@example.com`;
  const junk = await signIn(junkEmail);
  const rejected = await post('/submit/prescreen', {
    name: `Junk ${stamp}`,
    url: `https://example.com/junk-${stamp}`,
    tagline: 'Junk submission for the suite.',
    description: 'Deliberately rejected by the prescreen gate. xx-force-reject-xx',
    category: 'analytics',
    pricing: 'free',
  }, junk.token);
  check('junk submission is rejected', rejected.status === 422);
  const message = String(rejected.json?.message ?? '');
  check(
    'rejection wording is neutral — no score, no threshold',
    !/\d{1,3}\s*\/\s*100|score|threshold/i.test(message),
    message,
  );

  const afterReject = await post('/submit/prescreen', {
    name: `Junk again ${stamp}`,
    url: `https://example.com/junk2-${stamp}`,
    tagline: 'Second attempt after a rejection.',
    description: 'The rejection should already have burned the attempt. xx-force-pass-xx',
    category: 'analytics',
    pricing: 'free',
  }, junk.token);
  check('a rejection burns the daily attempt', afterReject.status === 429);

  console.log('\nsubmit: pass path + ticket binding');
  let badgeSlug: string | null = null;
  const maker = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(
      badgeSlug
        ? `<!doctype html><html><body><a href="https://${SITE_HOST}/tools/${badgeSlug}">Featured on saasgrow.ai</a></body></html>`
        : '<!doctype html><html><body><p>No badge yet.</p></body></html>',
    );
  });
  await new Promise<void>((r) => maker.listen(MAKER_PORT, () => r()));

  const submission = {
    name: `E2E Tool ${stamp}`,
    url: `http://localhost:${MAKER_PORT}/`,
    tagline: 'Exercises the full submit flow.',
    description: 'A submission that should pass the prescreen gate. xx-force-pass-xx',
    category: 'analytics',
    pricing: 'freemium' as const,
  };

  const pre = await post('/submit/prescreen', submission, token);
  check('prescreen passes and issues a ticket', pre.status === 200 && !!pre.json?.ticket);
  check('finalize rejects a forged ticket', (await post('/submit/finalize', { ...submission, ticket: 'forged.token' }, token)).status === 403);
  check(
    'the ticket is bound to the submitted URL',
    (await post('/submit/finalize', { ...submission, url: 'https://elsewhere.example/x', ticket: pre.json.ticket }, token)).status === 403,
  );

  const finalized = await post('/submit/finalize', { ...submission, ticket: pre.json.ticket }, token);
  check('finalize creates the listing', finalized.status === 200 && !!finalized.json?.slug);
  check('the listing starts pending, not live', finalized.json?.status === 'pending');
  const slug = finalized.json.slug as string;

  check(
    'per-email daily cap blocks a second submission',
    (await post('/submit/prescreen', { ...submission, url: `https://example.com/other-${stamp}` }, token)).status === 429,
  );

  console.log('\ndashboard: what a maker may see');
  const mine = await get('/me/tools', token);
  check('dashboard lists the submission', mine.json?.tools?.some((t: any) => t.slug === slug));
  const serialised = JSON.stringify(mine.json);
  check('no ai_score anywhere in the payload', !serialised.includes('ai_score'));
  check('no admin-only event data in the payload', !/"data"\s*:/.test(serialised));
  check('a timeline is present', (mine.json?.tools?.[0]?.timeline?.length ?? 0) > 0);

  console.log('\nbadge: the dofollow link is earned');
  const before = await post('/badge/verify', { slug }, token);
  check('verify fails while the badge is absent', before.status === 404);
  check('the checker tried more than one URL', (before.json?.checked?.length ?? 0) >= 2);

  badgeSlug = slug; // the maker adds the badge to their site

  const after = await post('/badge/verify', { slug }, token);
  check('verify succeeds once the badge is present', after.status === 200, JSON.stringify(after.json));
  check('the listing publishes instantly', after.json?.status === 'approved');
  check('render mode recorded as html', after.json?.render_mode === 'html');

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const row = await client.query('select status, badge_verified, link_rel, listed_at from tools where slug = $1', [slug]);
    const tool = row.rows[0];
    check('status is approved in the database', tool?.status === 'approved');
    check('badge_verified is true', tool?.badge_verified === true);
    check('link_rel flipped to dofollow via the hook', tool?.link_rel === 'dofollow', String(tool?.link_rel));
    check('listed_at is set', Boolean(tool?.listed_at));

    const curated = await client.query('select link_rel from tools where curated = true limit 10');
    check('curated imports remain nofollow', curated.rows.every((r) => r.link_rel === 'nofollow'));
  } finally {
    await client.end();
  }

  await new Promise((r) => setTimeout(r, 400));
  const published = await newestEmailFor(makerEmail);
  check('a "you are live" email was sent', /is live/i.test(published));
  check('the published email carries no score', !/\d{1,3}\s*\/\s*100|scored?\b/i.test(published));

  console.log('\nfunnel dedupe');
  const visitor = `v-${stamp}`;
  await post('/funnel', { visitor_id: visitor, step: 'cta_click' });
  check('a duplicate funnel event is absorbed idempotently', (await post('/funnel', { visitor_id: visitor, step: 'cta_click' })).status === 200);

  console.log('\ncron trigger');
  check('trigger without the secret is refused', (await post('/internal/cron/badge-daily')).status === 401);
  check(
    'an unknown job is a 404',
    (await post('/internal/cron/not-a-job', {}, undefined, { 'x-cron-secret': process.env.CRON_SECRET ?? '' })).status === 404,
  );

  maker.close();

  console.log(`\n${passed}/${passed + failures.length} checks passed`);
  if (failures.length > 0) {
    console.error(`\nFAILED: ${failures.join('; ')}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error('E2E ERROR:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
