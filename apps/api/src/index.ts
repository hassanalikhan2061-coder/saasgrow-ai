import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';

import { cronRouter, registerCrons } from './crons/index';
import { env, missingProductionConfig } from './env';
import { adminRouter } from './routes/admin';
import { authRouter } from './routes/auth';
import { badgeRouter } from './routes/badge';
import { dashboardRouter } from './routes/dashboard';
import { funnelRouter } from './routes/funnel';
import { submitRouter } from './routes/submit';

const app = express();

// Railway and Cloudflare both sit in front of this service.
app.set('trust proxy', true);

app.use(express.json({ limit: '1mb' }));
app.use(cors({ origin: env.webOrigin, credentials: false }));

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'saasgrow-api',
    env: env.nodeEnv,
    providers: {
      scorer: env.scorerProvider,
      email: env.emailProvider,
      turnstile: env.turnstile ? 'enforced' : 'no-op pass',
    },
    database: env.databaseUrl ? 'configured' : 'not configured',
  });
});

app.use('/auth', authRouter);
app.use('/submit', submitRouter);
app.use('/badge', badgeRouter);
app.use('/me', dashboardRouter);
app.use('/funnel', funnelRouter);
app.use('/admin', adminRouter);
app.use('/internal/cron', cronRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[api] unhandled:', error);
  // Never leak an internal message to a caller.
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

const server = app.listen(env.port, () => {
  const missing = missingProductionConfig();

  console.log(`[api] listening on http://localhost:${env.port}`);
  console.log(
    `[api] scorer=${env.scorerProvider} email=${env.emailProvider} ` +
      `turnstile=${env.turnstile ? 'enforced' : 'no-op'}`,
  );
  if (missing.length > 0) {
    console.warn(
      `[api] running without ${missing.join(', ')} — fine for local dev, ` +
        'required in production. See docs/OWNER-SETUP.md.',
    );
  }

  registerCrons();
});

const shutdown = (signal: string) => {
  console.log(`[api] ${signal} received, closing`);
  server.close(() => process.exit(0));
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
