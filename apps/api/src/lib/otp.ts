import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

import { db } from './payload';
import { findAccount } from './accounts';

/**
 * Email one-time codes.
 *
 * The code is never stored. What is stored is an HMAC of it under PAYLOAD_SECRET, so a
 * database read does not hand an attacker a working credential.
 */

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_THROTTLE_MS = 60 * 1000;

function hashCode(code: string): string {
  return createHmac('sha256', process.env.PAYLOAD_SECRET || 'dev-secret').update(code).digest('hex');
}

export type IssueResult =
  | { ok: true; code: string }
  | { ok: false; reason: 'throttled'; retryAfterSeconds: number };

export async function issueOtp(email: string): Promise<IssueResult> {
  const account = await findAccount(email);

  if (account) {
    const record = account as { otp_last_sent_at?: string | null; id: string | number };
    const lastSent = record.otp_last_sent_at ? Date.parse(record.otp_last_sent_at) : 0;
    const elapsed = Date.now() - lastSent;

    if (lastSent && elapsed < RESEND_THROTTLE_MS) {
      return {
        ok: false,
        reason: 'throttled',
        retryAfterSeconds: Math.ceil((RESEND_THROTTLE_MS - elapsed) / 1000),
      };
    }
  }

  // randomInt is CSPRNG-backed; Math.random would make codes guessable.
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');

  const payload = await db();
  const data = {
    otp_hash: hashCode(code),
    otp_expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
    otp_attempts: 0,
    otp_last_sent_at: new Date().toISOString(),
  };

  if (account) {
    await payload.update({ collection: 'accounts', id: account.id, data });
  } else {
    await payload.create({ collection: 'accounts', data: { email: email.toLowerCase(), ...data } });
  }

  return { ok: true, code };
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'no_code' | 'expired' | 'too_many_attempts' | 'mismatch' };

export async function verifyOtp(email: string, code: string): Promise<VerifyResult> {
  const account = (await findAccount(email)) as
    | (({ id: string | number } & {
        otp_hash?: string | null;
        otp_expires_at?: string | null;
        otp_attempts?: number | null;
      }) | null);

  if (!account?.otp_hash || !account.otp_expires_at) return { ok: false, reason: 'no_code' };

  if (Date.parse(account.otp_expires_at) < Date.now()) return { ok: false, reason: 'expired' };

  const attempts = account.otp_attempts ?? 0;
  if (attempts >= MAX_ATTEMPTS) return { ok: false, reason: 'too_many_attempts' };

  const payload = await db();

  const expected = Buffer.from(account.otp_hash);
  const actual = Buffer.from(hashCode(code));
  const matches = expected.length === actual.length && timingSafeEqual(expected, actual);

  if (!matches) {
    // Count the failure before returning, so a brute-force run exhausts the cap.
    await payload.update({
      collection: 'accounts',
      id: account.id,
      data: { otp_attempts: attempts + 1 },
    });
    return { ok: false, reason: 'mismatch' };
  }

  // Single-use: clear the code so a captured email cannot be replayed.
  await payload.update({
    collection: 'accounts',
    id: account.id,
    data: {
      otp_hash: null,
      otp_expires_at: null,
      otp_attempts: 0,
      verified: true,
      verified_at: new Date().toISOString(),
      last_login_at: new Date().toISOString(),
    },
  });

  return { ok: true };
}
