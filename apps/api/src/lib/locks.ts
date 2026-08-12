import { createHash } from 'node:crypto';

import { Pool } from 'pg';

/**
 * Postgres advisory locks.
 *
 * Every cron runs under one. Railway can run more than one instance of this service, and
 * node-cron fires on each of them — without a lock, the daily badge job would check and
 * potentially unpublish the same listings twice, and send two warning emails.
 *
 * pg_try_advisory_lock returns immediately rather than queueing: if another instance
 * already holds it, this one skips the run entirely, which is the correct behaviour for
 * a job that runs again tomorrow.
 */

let pool: Pool | null = null;

function getPool(): Pool {
  pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  return pool;
}

/** Stable 63-bit key from a job name. */
function lockKey(name: string): bigint {
  const digest = createHash('sha256').update(name).digest();
  return digest.readBigInt64BE(0) & 0x7fffffffffffffffn;
}

export type LockOutcome<T> = { ran: true; result: T } | { ran: false; reason: 'locked' };

export async function withAdvisoryLock<T>(
  name: string,
  fn: () => Promise<T>,
): Promise<LockOutcome<T>> {
  const client = await getPool().connect();
  const key = lockKey(name);

  try {
    const acquired = await client.query<{ locked: boolean }>(
      'select pg_try_advisory_lock($1) as locked',
      [key.toString()],
    );

    if (!acquired.rows[0]?.locked) {
      return { ran: false, reason: 'locked' };
    }

    try {
      return { ran: true, result: await fn() };
    } finally {
      // Session-scoped lock: release explicitly, or it survives until the connection is
      // returned to the pool and reused by something else.
      await client.query('select pg_advisory_unlock($1)', [key.toString()]);
    }
  } finally {
    client.release();
  }
}

export async function closeLockPool(): Promise<void> {
  await pool?.end();
  pool = null;
}
