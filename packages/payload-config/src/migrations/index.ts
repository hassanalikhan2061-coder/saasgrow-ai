/**
 * Hand-written SQL migrations, applied in array order.
 *
 * Every migration is registered here explicitly — when the Payload config is consumed
 * from a workspace package, Payload does not discover migration files on disk.
 *
 * Each migration exposes its raw SQL as well as the up/down functions, so
 * `pnpm verify:migrations` can execute the statements inside BEGIN … ROLLBACK and assert
 * the resulting schema before anything is shipped.
 *
 * Two rules, each of which cost the flagship a real incident:
 *
 *  1. Adding a value to an existing enum and backfilling with it CANNOT be done in one
 *     migration via `ALTER TYPE … ADD VALUE`. Postgres refuses to use the new value
 *     inside the transaction that added it, and Payload wraps every migration in one.
 *     Replace the type instead: cast the column to text, drop the type, recreate it with
 *     the complete value set, backfill, cast back.
 *
 *  2. Never rely on dev-mode schema push to produce production schema. Push is gated to
 *     local databases in db.ts; anything that must exist in production has to exist in a
 *     migration here. That specifically includes the compound unique index on
 *     funnel_events (visitor_id, step), which has no expression in Payload's collection
 *     config and therefore appears in no schema push.
 */

import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres';

export type Migration = {
  name: string;
  up: (args: MigrateUpArgs) => Promise<void>;
  down: (args: MigrateDownArgs) => Promise<void>;
  /** The same statements the up() function runs, for the verification harness. */
  upSQL: string;
  downSQL: string;
};

export const migrations: Migration[] = [];
