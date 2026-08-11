import cors from 'cors';
import express from 'express';

import { env, missingProductionConfig } from './env';

const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(
  cors({
    origin: env.webOrigin,
    credentials: false,
  }),
);

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'saasgrow-api',
    env: env.nodeEnv,
    // Which fallback each adapter picked. Useful as the first check after the owner
    // sets a real credential: the provider name here should flip.
    providers: {
      scorer: env.scorerProvider,
      email: env.emailProvider,
      turnstile: env.turnstile ? 'enforced' : 'no-op pass',
    },
    database: env.databaseUrl ? 'configured' : 'not configured',
  });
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
});

const shutdown = (signal: string) => {
  console.log(`[api] ${signal} received, closing`);
  server.close(() => process.exit(0));
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
