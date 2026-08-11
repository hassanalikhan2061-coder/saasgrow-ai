import { withPayload } from '@payloadcms/next/withPayload';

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
