import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { withPayload } from '@payloadcms/next/withPayload';

/**
 * Load the repository-root .env.
 *
 * `next dev` and `next build` only read .env files sitting in the app directory, but in
 * this monorepo the root .env is the single source of truth — the api, the migration CLI
 * and the seed all read it. Without this, the CMS starts with no PAYLOAD_SECRET and
 * every request fails with "missing secret key".
 *
 * next.config runs in the same Node process that serves the app, so assigning here
 * reaches Payload before it initialises. In production Railway injects real environment
 * variables and no .env file exists, which is why the check is conditional.
 */
const rootEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

/**
 * ⚠️ `next build` typechecks every workspace package it imports, because they are
 * consumed from source. A type error in @saasgrow/payload-config fails the cms build —
 * and a failed build on Railway leaves the OLD image serving while the deploy still
 * reports SUCCESS. After any cms deploy, confirm the change in the DATABASE
 * (payload_migrations row / information_schema), never by reading deploy status.
 */

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@saasgrow/payload-config', '@saasgrow/adapters', '@saasgrow/notifications'],
  outputFileTracingRoot: new URL('../../', import.meta.url).pathname,
};

export default withPayload(nextConfig, { devBundleServerPackages: false });
