import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { lexicalEditor } from '@payloadcms/richtext-lexical';
import { buildConfig } from 'payload';

import { collections } from './collections/index';
import { buildDatabaseAdapter } from './db';
import { buildStoragePlugin } from './storage';

const dirname = path.dirname(fileURLToPath(import.meta.url));

export const config = buildConfig({
  secret: process.env.PAYLOAD_SECRET || '',
  serverURL: process.env.PUBLIC_CMS_URL || 'http://localhost:3000',
  admin: {
    user: 'users',
    importMap: {
      // Written by `payload generate:importmap`, which MUST run in the cms build.
      baseDir: path.resolve(dirname, '../../../apps/cms/src'),
    },
  },
  collections,
  editor: lexicalEditor(),
  db: buildDatabaseAdapter(),
  plugins: [buildStoragePlugin()],
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  cors: [process.env.WEB_ORIGIN || 'http://localhost:4321'],
  csrf: [process.env.WEB_ORIGIN || 'http://localhost:4321'],
});

export default config;
export { collections } from './collections/index';
export * from './access/index';
