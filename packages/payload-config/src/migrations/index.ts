/**
 * Migration registry, applied in array order.
 *
 * ⚠️ `payload migrate:create` REWRITES this file and enumerates everything in this
 * directory. Only migrations belong here — a helper script placed alongside them gets
 * registered as a migration (which is how the verification harness ended up in this list
 * once). The harness now lives in ../scripts/verify-migrations.ts.
 *
 * Two rules, each of which cost the flagship a real incident:
 *
 *  1. Adding a value to an existing enum and backfilling with it CANNOT be done in one
 *     migration via `ALTER TYPE … ADD VALUE`. Postgres refuses to use the new value
 *     inside the transaction that added it, and Payload wraps every migration in one.
 *     Replace the type instead: cast the column to text, drop the type, recreate it with
 *     the full value set, backfill, cast back.
 *
 *  2. Verify every migration against the target schema inside BEGIN … ROLLBACK before
 *     shipping — including proving that unique indexes actually raise on duplicates.
 *     Run `pnpm --filter @saasgrow/payload-config verify:migrations`.
 *
 * Note that 20260812_072443_initial contains a HAND-WRITTEN statement appended after the
 * generated block: the compound unique index on funnel_events (visitor_id, step), which
 * Payload's config cannot express. Regenerating that file will not reproduce it.
 */

import * as migration_20260812_072443_initial from './20260812_072443_initial';

export const migrations = [
  {
    up: migration_20260812_072443_initial.up,
    down: migration_20260812_072443_initial.down,
    name: '20260812_072443_initial',
  },
];
