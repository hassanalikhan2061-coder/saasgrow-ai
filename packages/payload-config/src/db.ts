import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { postgresAdapter } from '@payloadcms/db-postgres';

import { migrations } from './migrations/index';

const migrationDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

/**
 * Dev-mode schema push is allowed ONLY against a database on this machine.
 *
 * Running a dev-mode Payload against a remote/prod database writes a `batch: -1`
 * marker row into payload_migrations. The cms container then hangs forever on boot
 * because `payload migrate` prompts about it and there is no TTY to answer — which
 * presents as a full outage, not as a failed deploy. The host check below is the
 * guard: it cannot be bypassed by forgetting to set NODE_ENV.
 */
function isLocalDatabase(connectionString: string | undefined): boolean {
  if (!connectionString) return false;
  try {
    const { hostname } = new URL(connectionString);
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === 'host.docker.internal'
    );
  } catch {
    return false;
  }
}

export function buildDatabaseAdapter() {
  const connectionString = process.env.DATABASE_URL;
  const push = process.env.NODE_ENV !== 'production' && isLocalDatabase(connectionString);

  if (!push && process.env.NODE_ENV !== 'production') {
    console.warn(
      '[payload] schema push disabled: DATABASE_URL is not a local host. ' +
        'Apply changes with a migration (pnpm migrate) instead.',
    );
  }

  return postgresAdapter({
    pool: { connectionString },
    push,
    migrationDir,
    prodMigrations: migrations,
  });
}
