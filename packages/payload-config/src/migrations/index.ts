/**
 * Hand-written SQL migrations, applied in array order.
 *
 * Every migration is registered here explicitly — Payload does not discover files in
 * this directory on its own when the config is consumed from a workspace package.
 *
 * Two rules that cost the flagship real incidents:
 *   - Adding a value to an existing enum and backfilling with it CANNOT happen in one
 *     migration via `ALTER TYPE ... ADD VALUE`; Postgres refuses to use the new value
 *     inside the transaction that added it, and Payload wraps each migration in one.
 *     Replace the type instead: cast the column to text, drop the type, recreate it
 *     with the full value set, backfill, cast back.
 *   - Verify every migration against the target schema inside BEGIN … ROLLBACK before
 *     shipping it, including proving that unique indexes actually raise on duplicates.
 */

import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres';

export type Migration = {
  name: string;
  up: (args: MigrateUpArgs) => Promise<void>;
  down: (args: MigrateDownArgs) => Promise<void>;
};

export const migrations: Migration[] = [];
