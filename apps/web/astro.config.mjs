// @ts-check
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

/**
 * This file is shared by `astro dev` and `astro build`, and one setting must differ
 * between them — hence the argv check rather than an env var, which would have to be
 * remembered on every invocation.
 */
const isBuild = process.argv.includes('build');

export default defineConfig({
  output: 'server',
  adapter: cloudflare({
    platformProxy: { enabled: true },
    // Workers have no sharp at runtime; images are optimised at build time instead.
    imageService: 'compile',
  }),
  integrations: [react()],
  site: process.env.PUBLIC_SITE_URL || 'http://localhost:4321',
  server: { port: 4321 },
  vite: {
    resolve: {
      /**
       * Workers have no MessageChannel, so the default react-dom/server build throws
       * at runtime on Cloudflare; server.edge is the build that works there.
       *
       * Applying it unconditionally is the trap: the edge build breaks `astro dev`,
       * which runs on Node. Production build only.
       */
      alias: isBuild ? { 'react-dom/server': 'react-dom/server.edge' } : {},
    },
  },
});
