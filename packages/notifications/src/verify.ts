import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createLogEmailProvider, createMockScorer, createScorer, resolveEmailProvider, resolveScorerProvider } from '@saasgrow/adapters';

import {
  badgeUnpublishedEmail,
  badgeWarningEmail,
  createAdminToken,
  createPrescreenTicket,
  createSessionToken,
  encodeToken,
  listingPublishedEmail,
  magicLinkEmail,
  otpEmail,
  verifyAdminToken,
  verifyPrescreenTicket,
  verifySessionToken,
} from './index';

/**
 * Phase 2 verification. Run with:
 *   pnpm --filter @saasgrow/notifications verify
 *
 * Asserts the properties that are easy to break silently later: token shapes staying
 * disjoint, ticket binding, mock determinism, policy flags not moving scores, and the
 * absence of any score in outbound email.
 */

let passed = 0;
const failures: string[] = [];

function check(label: string, condition: boolean, detail?: string): void {
  if (condition) {
    passed += 1;
    console.log(`  ok   ${label}`);
  } else {
    failures.push(detail ? `${label} — ${detail}` : label);
    console.log(`  FAIL ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

const SECRET = 'test-secret-not-used-anywhere-real-0000';

const SAMPLE = {
  name: 'Northgate Analytics',
  url: 'https://example.com/northgate',
  tagline: 'Turn raw events into clear dashboards.',
  description: 'Collects product events and builds funnel and retention views without a data team.',
  category: 'analytics',
  pricing: 'freemium' as const,
};

async function main(): Promise<void> {
  console.log('\nscorer (mock)');
  const scorer = createMockScorer();

  const a = await scorer.score(SAMPLE);
  const b = await scorer.score(SAMPLE);
  check('deterministic across runs', a.score === b.score && a.rationale === b.rationale);
  check('score within 0-100', a.score >= 0 && a.score <= 100, `got ${a.score}`);
  check('genuine product is valid', a.is_valid === true);
  check('genuine product is not hard-rejected', a.hard_reject === false);
  check('exactly one consideration', typeof a.consideration === 'string' && a.consideration.length > 0);

  const casino = await scorer.score({ ...SAMPLE, description: 'The best online casino bonuses.' });
  check('hard-reject keyword triggers hard_reject', casino.hard_reject === true);

  const agency = await scorer.score({
    ...SAMPLE,
    description: 'We are a growth agency and we build custom dashboards for you.',
  });
  check('services business fails is_valid', agency.is_valid === false);
  check('services rejection is score-independent', agency.hard_reject === false);

  const scraper = await scorer.score({
    ...SAMPLE,
    description: 'A web scraper that collects competitor pricing automatically.',
  });
  check('contested product sets policy_flag', scraper.policy_flag === true);
  check(
    'policy_flag does not depress the score into reject territory',
    scraper.score >= 45,
    `score ${scraper.score}`,
  );

  const forcedLow = await scorer.score({ ...SAMPLE, description: 'xx-force-reject-xx' });
  const forcedHigh = await scorer.score({ ...SAMPLE, description: 'xx-force-pass-xx' });
  check('force-reject hook scores low', forcedLow.score < 20, `got ${forcedLow.score}`);
  check('force-pass hook scores high', forcedHigh.score > 85, `got ${forcedHigh.score}`);

  console.log('\nprovider selection (zero credentials)');
  check('scorer falls back to mock', resolveScorerProvider({} as NodeJS.ProcessEnv) === 'mock');
  check('email falls back to log', resolveEmailProvider({} as NodeJS.ProcessEnv) === 'log');
  check(
    'configured-but-keyless scorer still degrades to mock',
    resolveScorerProvider({ SCORER_PROVIDER: 'claude' } as NodeJS.ProcessEnv) === 'mock',
  );
  check('createScorer with empty env returns mock', createScorer({} as NodeJS.ProcessEnv).name === 'mock');

  console.log('\ntokens');
  const session = createSessionToken('Maker@Example.com', SECRET);
  const decodedSession = verifySessionToken(session, SECRET);
  check('session round-trips', decodedSession?.email === 'maker@example.com');
  check('session rejected under a different secret', verifySessionToken(session, 'other') === null);
  check('tampered session rejected', verifySessionToken(`${session}x`, SECRET) === null);

  const admin = createAdminToken('staff@example.com', SECRET);
  check('admin round-trips', verifyAdminToken(admin, SECRET)?.e === 'staff@example.com');

  // The single most important pair of assertions in this file.
  check('founder token CANNOT be used as admin', verifyAdminToken(session, SECRET) === null);
  check('admin token CANNOT be used as a founder session', verifySessionToken(admin, SECRET) === null);

  const expired = encodeToken({ email: 'a@b.co', exp: Math.floor(Date.now() / 1000) - 60 }, SECRET);
  check('expired token rejected', verifySessionToken(expired, SECRET) === null);

  console.log('\nprescreen ticket');
  const ticket = createPrescreenTicket('maker@example.com', SAMPLE.url, a, SECRET);
  check(
    'ticket verifies for its own submission',
    verifyPrescreenTicket(ticket, 'maker@example.com', SAMPLE.url, SECRET) !== null,
  );
  check(
    'ticket rejected for a different URL',
    verifyPrescreenTicket(ticket, 'maker@example.com', 'https://evil.example', SECRET) === null,
  );
  check(
    'ticket rejected for a different email',
    verifyPrescreenTicket(ticket, 'someone@else.com', SAMPLE.url, SECRET) === null,
  );

  console.log('\nemail: log provider');
  const outbox = await mkdtemp(path.join(tmpdir(), 'saasgrow-outbox-'));
  const provider = createLogEmailProvider(outbox);
  const otp = otpEmail('284917');
  await provider.send({ to: 'maker@example.com', ...otp });

  const files = await readdir(outbox);
  check('outbox file written', files.length === 1, `found ${files.length}`);
  const written = await readFile(path.join(outbox, files[0] as string), 'utf8');
  check('OTP code readable from the outbox file', written.includes('284917'));
  check('recipient recorded in the file', written.includes('maker@example.com'));

  console.log('\nthe score rule');
  const rendered = [
    otpEmail('123456'),
    magicLinkEmail('https://saasgrow.ai/dashboard?t=x'),
    listingPublishedEmail('Northgate Analytics', 'https://saasgrow.ai/tools/northgate-analytics'),
    badgeWarningEmail('Northgate', 'https://saasgrow.ai/tools/northgate', 'https://saasgrow.ai/dashboard'),
    badgeUnpublishedEmail('Northgate', 'https://saasgrow.ai/dashboard'),
  ];

  // A score would most plausibly leak as "N/100" or as the word "score".
  const scoreShaped = /\b\d{1,3}\s*\/\s*100\b|\bscored?\b|\bscore\b/i;
  const leaking = rendered.filter(
    (email) => scoreShaped.test(email.subject) || scoreShaped.test(email.text) || scoreShaped.test(email.html),
  );
  check('no template mentions a score', leaking.length === 0, leaking.map((e) => e.subject).join('; '));

  check(
    'approval email leads with being live, not with a grade',
    listingPublishedEmail('X', 'https://e.co').subject.includes('is live'),
  );

  console.log(`\n${passed}/${passed + failures.length} checks passed`);
  if (failures.length > 0) {
    console.error(`\n${failures.length} FAILED:`);
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
