import { resolveEmailProvider, resolveScorerProvider, turnstileEnabled } from '@saasgrow/adapters';

/**
 * Runtime configuration.
 *
 * Nothing here throws on a missing value. The API has to boot with an empty .env so the
 * whole flow can be exercised locally before the owner holds any credentials; each
 * missing value degrades to a documented local behaviour instead.
 */

const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const env = {
  port: num(process.env.PORT, 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',

  databaseUrl: process.env.DATABASE_URL,
  payloadSecret: process.env.PAYLOAD_SECRET,
  cronSecret: process.env.CRON_SECRET,

  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:4321',
  siteUrl: process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321',

  scorerProvider: resolveScorerProvider(),
  emailProvider: resolveEmailProvider(),
  turnstile: turnstileEnabled(),

  prescreenThreshold: num(process.env.PRESCREEN_THRESHOLD, 55),
  freeDailyPerEmailCap: num(process.env.FREE_DAILY_PER_EMAIL_CAP, 1),
  freeDailyGlobalCap: num(process.env.FREE_DAILY_GLOBAL_CAP, 50),
  indexDripBatch: num(process.env.INDEX_DRIP_BATCH, 25),

  googleClientId: process.env.GOOGLE_CLIENT_ID,
} as const;

/**
 * Values the API cannot invent for itself. Missing ones are reported at boot as a
 * warning rather than a crash — a local checkout is expected to be missing all of them.
 */
export function missingProductionConfig(): string[] {
  const missing: string[] = [];
  if (!env.databaseUrl) missing.push('DATABASE_URL');
  if (!env.payloadSecret) missing.push('PAYLOAD_SECRET');
  if (!env.cronSecret) missing.push('CRON_SECRET');
  return missing;
}
