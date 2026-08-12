import { Client } from 'pg';

/**
 * Migration verification harness.
 *
 *   pnpm --filter @saasgrow/payload-config verify:migrations
 *
 * Run this against a database that has already had `payload migrate` applied. It opens a
 * transaction, asserts the schema the migration was supposed to produce, proves every
 * unique constraint by actually violating it, and then ROLLS BACK. Nothing is left
 * behind, so it is safe against a database that already holds data.
 *
 * This file deliberately lives OUTSIDE src/migrations. Payload's `migrate:create`
 * enumerates that directory and will register any file it finds there as a migration —
 * which it did, once.
 *
 * Why prove uniqueness by violating it: a unique index that was declared but silently
 * not created looks identical in a diff to one that works. The difference only shows up
 * as duplicate rows in production, long after the migration was reviewed and approved.
 */

type Assertion = { label: string; ok: boolean; detail?: string };

const results: Assertion[] = [];

function record(label: string, ok: boolean, detail?: string): void {
  results.push({ label, ok, ...(detail === undefined ? {} : { detail }) });
}

async function tableExists(client: Client, table: string): Promise<boolean> {
  const { rows } = await client.query(
    `select 1 from information_schema.tables where table_schema = 'public' and table_name = $1`,
    [table],
  );
  return rows.length > 0;
}

async function enumValues(client: Client, typeName: string): Promise<string[]> {
  const { rows } = await client.query<{ value: string }>(
    `select e.enumlabel as value from pg_type t
       join pg_enum e on e.enumtypid = t.oid
      where t.typname = $1 order by e.enumsortorder`,
    [typeName],
  );
  return rows.map((row) => row.value);
}

async function uniqueIndexExists(client: Client, indexName: string): Promise<boolean> {
  const { rows } = await client.query(
    `select 1 from pg_indexes
      where schemaname = 'public' and indexname = $1 and indexdef ilike 'CREATE UNIQUE%'`,
    [indexName],
  );
  return rows.length > 0;
}

/** Proves a constraint by breaking it. A savepoint keeps the failure contained. */
async function expectUniqueViolation(
  client: Client,
  label: string,
  statements: string[],
): Promise<void> {
  await client.query('savepoint probe');
  try {
    for (const statement of statements) await client.query(statement);
    record(label, false, 'duplicate was ACCEPTED — the unique index is not enforcing');
  } catch (error) {
    const code = (error as { code?: string }).code;
    record(label, code === '23505', code === '23505' ? undefined : `unexpected SQLSTATE ${code}`);
  } finally {
    await client.query('rollback to savepoint probe');
  }
}

async function expectAccepted(client: Client, label: string, statements: string[]): Promise<void> {
  await client.query('savepoint probe');
  try {
    for (const statement of statements) await client.query(statement);
    record(label, true);
  } catch (error) {
    record(label, false, `rejected a legitimate row: ${(error as Error).message}`);
  } finally {
    await client.query('rollback to savepoint probe');
  }
}

async function verify(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not set.');

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query('begin');

    const applied = await client.query<{ name: string; batch: number }>(
      'select name, batch from payload_migrations order by id',
    );
    record('payload_migrations has at least one row', applied.rows.length > 0);
    // A batch of -1 is the dev-push marker that hangs a container's boot migrate.
    record(
      'no dev-push marker (batch -1) present',
      applied.rows.every((row) => row.batch !== -1),
      applied.rows.filter((r) => r.batch === -1).map((r) => r.name).join(', '),
    );

    for (const table of [
      'users',
      'accounts',
      'categories',
      'tools',
      'submission_events',
      'funnel_events',
      'media',
      'payload_locked_documents',
      'payload_locked_documents_rels',
    ]) {
      record(`table ${table}`, await tableExists(client, table));
    }

    const enums: Record<string, string[]> = {
      enum_tools_pricing: ['free', 'freemium', 'paid'],
      enum_tools_status: ['pending', 'approved', 'rejected', 'needs_changes'],
      enum_tools_tier: ['free'],
      enum_tools_link_rel: ['dofollow', 'nofollow', 'sponsored'],
      enum_tools_badge_render_mode: ['html', 'rendered'],
      enum_funnel_events_step: ['cta_click', 'signup', 'form_complete', 'badge_copy', 'badge_verify'],
      enum_media_kind: ['logo', 'screenshot', 'og', 'other'],
    };

    for (const [typeName, expected] of Object.entries(enums)) {
      const actual = await enumValues(client, typeName);
      const matches = actual.length === expected.length && expected.every((v) => actual.includes(v));
      record(
        `enum ${typeName}`,
        matches,
        matches ? undefined : `expected [${expected.join(', ')}] got [${actual.join(', ')}]`,
      );
    }

    for (const index of [
      'accounts_email_idx',
      'categories_slug_idx',
      'tools_slug_idx',
      'funnel_events_visitor_id_step_idx',
    ]) {
      record(`unique index ${index}`, await uniqueIndexExists(client, index));
    }

    await expectUniqueViolation(client, 'accounts.email rejects a duplicate', [
      `insert into accounts (email) values ('probe@example.com')`,
      `insert into accounts (email) values ('probe@example.com')`,
    ]);

    await expectUniqueViolation(client, 'tools.slug rejects a duplicate', [
      `insert into tools (name, url, slug, status) values ('A', 'https://a.example', 'probe-slug', 'pending')`,
      `insert into tools (name, url, slug, status) values ('B', 'https://b.example', 'probe-slug', 'pending')`,
    ]);

    await expectUniqueViolation(
      client,
      'funnel_events rejects the same (visitor_id, step) twice',
      [
        `insert into funnel_events (visitor_id, step) values ('probe-visitor', 'signup')`,
        `insert into funnel_events (visitor_id, step) values ('probe-visitor', 'signup')`,
      ],
    );

    // The compound index must not be so strict that it blocks legitimate funnel rows.
    await expectAccepted(client, 'funnel_events allows a second distinct step per visitor', [
      `insert into funnel_events (visitor_id, step) values ('probe-visitor-2', 'signup')`,
      `insert into funnel_events (visitor_id, step) values ('probe-visitor-2', 'badge_copy')`,
    ]);

    await expectAccepted(client, 'funnel_events allows the same step for another visitor', [
      `insert into funnel_events (visitor_id, step) values ('probe-a', 'signup')`,
      `insert into funnel_events (visitor_id, step) values ('probe-b', 'signup')`,
    ]);
  } finally {
    // Always roll back: verification must never mutate the target database.
    await client.query('rollback');
    await client.end();
  }

  const failed = results.filter((r) => !r.ok);
  for (const r of results) {
    console.log(`  ${r.ok ? 'ok  ' : 'FAIL'} ${r.label}${r.detail ? ` — ${r.detail}` : ''}`);
  }
  console.log(`\n${results.length - failed.length}/${results.length} assertions passed`);

  if (failed.length > 0) {
    throw new Error(`${failed.length} assertion(s) failed — do not ship this migration.`);
  }
}

// exitCode, not process.exit() — see the note in seed/index.ts. The pg client is closed
// in the finally above, so the loop drains on its own and stdout flushes.
verify()
  .then(() => {
    process.exitCode = 0;
  })
  .catch((error: unknown) => {
    console.error('[verify] failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
