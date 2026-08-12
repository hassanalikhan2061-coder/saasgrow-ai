import { db } from './payload';

/**
 * Daily submission quotas.
 *
 * Enforced by COUNTING ROWS, never by a stored counter. Two consequences follow, and
 * both are intended:
 *
 *   - a rejected submission still burns the day's attempt, because the rejection writes
 *     a `status: 'rejected'` tool row;
 *   - the count survives restarts and is correct across multiple API instances, which a
 *     process-local counter would not be.
 *
 * The window resets at 00:00 UTC.
 */

export function startOfUtcDay(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export type QuotaVerdict =
  | { allowed: true }
  | { allowed: false; scope: 'email' | 'global'; used: number; cap: number };

export async function checkDailyQuota(email: string): Promise<QuotaVerdict> {
  const payload = await db();
  const since = startOfUtcDay().toISOString();

  const perEmailCap = Number(process.env.FREE_DAILY_PER_EMAIL_CAP ?? 1);
  const globalCap = Number(process.env.FREE_DAILY_GLOBAL_CAP ?? 50);

  const mine = await payload.count({
    collection: 'tools',
    where: {
      and: [
        { submitted_email: { equals: email.toLowerCase() } },
        { createdAt: { greater_than_equal: since } },
      ],
    },
  });

  if (mine.totalDocs >= perEmailCap) {
    return { allowed: false, scope: 'email', used: mine.totalDocs, cap: perEmailCap };
  }

  const all = await payload.count({
    collection: 'tools',
    where: {
      and: [{ curated: { equals: false } }, { createdAt: { greater_than_equal: since } }],
    },
  });

  if (all.totalDocs >= globalCap) {
    return { allowed: false, scope: 'global', used: all.totalDocs, cap: globalCap };
  }

  return { allowed: true };
}
