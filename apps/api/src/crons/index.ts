import cron from 'node-cron';
import { Router } from 'express';

import { requireCronSecret } from '../lib/auth';
import { handler } from '../lib/http';
import { withAdvisoryLock } from '../lib/locks';
import { JOBS, type JobName } from './jobs';

/** Runs a job under its advisory lock. Skipping when locked is success, not failure. */
export async function runJob(name: JobName): Promise<{ ran: boolean; summary?: unknown }> {
  const job = JOBS[name];
  const outcome = await withAdvisoryLock(`cron:${name}`, job);

  if (!outcome.ran) {
    console.log(`[cron] ${name} skipped — another instance holds the lock`);
    return { ran: false };
  }

  console.log(`[cron] ${name} done`, outcome.result);
  return { ran: true, summary: outcome.result };
}

const SCHEDULE: Record<JobName, string> = {
  'badge-daily': '17 3 * * *',
  'dead-link-daily': '43 4 * * *',
  'index-drip-weekly': '11 5 * * 1',
};

export function registerCrons(): void {
  if (!process.env.DATABASE_URL) {
    console.warn('[cron] not scheduled: DATABASE_URL is not configured');
    return;
  }

  for (const [name, expression] of Object.entries(SCHEDULE) as [JobName, string][]) {
    cron.schedule(expression, () => {
      void runJob(name).catch((error: unknown) => {
        console.error(`[cron] ${name} failed:`, error);
      });
    });
  }

  console.log(`[cron] scheduled: ${Object.keys(SCHEDULE).join(', ')}`);
}

export const cronRouter = Router();

/**
 * Manual trigger.
 *
 * ⚠️ POST only, and deliberately so. Any GET that mutates will eventually be fetched by
 * an email scanner or a link prefetcher — Gmail and Outlook SafeLinks both follow links
 * in messages — and a GET here would let a scanner unpublish listings. There is no GET
 * form of this route.
 */
cronRouter.post(
  '/:job',
  requireCronSecret,
  handler(async (req, res) => {
    const name = req.params.job as JobName;

    if (!(name in JOBS)) {
      res.status(404).json({ error: `Unknown job. Known: ${Object.keys(JOBS).join(', ')}` });
      return;
    }

    const result = await runJob(name);
    res.json({ ok: true, ...result });
  }),
);
