import { Client } from 'pg';

import { migrations } from './index';

/**
 * Migration verification harness.
 *
 *   pnpm --filter @saasgrow/payload-config verify:migrations
 *
 * Applies every registered migration inside a single transaction, asserts the schema it
 * produced, proves that each unique index actually raises on a duplicate, and then rolls
 * the whole thing back. Nothing is left behind, so it is safe to run against a database
 * that already has data.
 *
 * This exists because "the migration looked right" is not evidence. A unique index that
 * was declared but silently not created looks identical in a diff to one that works, and
 * the difference only shows up as duplicate rows in production.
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
    `select e.enumlabel as value
       from pg_type t
       join pg_enum e on e.enumtypid = t.oid
      where t.typname = $1
      order by e.enumsortorder`,
    [typeName],
  );
  return rows.map((row) => row.value);
}

async function indexExists(client: Client, indexName: string): Promise<boolean> {
  const { rows } = await client.query(
    `select 1 from pg_indexes where schemaname = 'public' and indexname = $1`,
    [indexName],
  );
  return rows.length > 0;
}

/**
 * Proves a unique constraint by violating it. A savepoint keeps the failure from
 * poisoning the outer transaction.
 */
async function expectUniqueViolation(
  client: Client,
  label: string,
  statements: string[],
): Promise<void> {
  await client.query('savepoint unique_probe');
  try {
    for (const statement of statements) {
      await client.query(statement);
    }
    record(label, false, 'duplicate insert was ACCEPTED — the unique index is not enforcing');
  } catch (error) {
    const code = (error as { code?: string }).code;
    // 23505 = unique_violation
    record(label, code === '23505', code === '23505' ? undefined : `unexpected SQLSTATE ${code}`);
  } finally {
    await client.query('rollback to savepoint unique_probe');
  }
}

async function verify(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set.');
  }

  if (migrations.length === 0) {
    throw new Error('No migrations are registered — nothing to verify.');
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query('begin');

    for (const migration of migrations) {
      await client.query(migration.upSQL);
      console.log(`[verify] applied ${migration.name}`);
    }

    // ── Tables ───────────────────────────────────────────────────────────────
    for (const table of [
      'users',
      'accounts',
      'categories',
      'tools',
      'submission_events',
      'funnel_events',
      'media',
    ]) {
      record(`table ${table}`, await tableExists(client, table));
    }

    // ── Enums: names mirror Payload's enum_<table>_<field> convention ────────
    const enumExpectations: Record<string, string[]> = {
      enum_tools_pricing: ['free', 'freemium', 'paid'],
      enum_tools_status: ['pending', 'approved', 'rejected', 'needs_changes'],
      enum_tools_tier: ['free'],
      enum_tools_link_rel: ['dofollow', 'nofollow', 'sponsored'],
      enum_tools_badge_render_mode: ['html', 'rendered'],
      enum_funnel_events_step: [
        'cta_click',
        'signup',
        'form_complete',
        'badge_copy',
        'badge_verify',
      ],
    };

    for (const [typeName, expected] of Object.entries(enumExpectations)) {
      const actual = await enumValues(client, typeName);
      const matches =
        actual.length === expected.length && expected.every((value) => actual.includes(value));
      record(
        `enum ${typeName}`,
        matches,
        matches ? undefined : `expected [${expected.join(', ')}], got [${actual.join(', ')}]`,
      );
    }

    // ── Indexes ─────────────────────────────────────────────────────────────
    for (const index of [
      'accounts_email_idx',
      'categories_slug_idx',
      'tools_slug_idx',
      'tools_status_idx',
      'funnel_events_visitor_id_step_idx',
    ]) {
      record(`index ${index}`, await indexExists(client, index));
    }

    // ── Unique constraints, proven by violating them ─────────────────────────
    await expectUniqueViolation(client, 'unique accounts.email', [
      `insert into accounts (email) values ('dup@example.com')`,
      `insert into accounts (email) values ('dup@example.com')`,
    ]);

    await expectUniqueViolation(client, 'unique tools.slug', [
      `insert into tools (name, slug, url, status) values ('A', 'dup-slug', 'https://a.example', 'pending')`,
      `insert into tools (name, slug, url, status) values ('B', 'dup-slug', 'https://b.example', 'pending')`,
    ]);

    await expectUniqueViolation(client, 'compound unique funnel_events (visitor_id, step)', [
      `insert into funnel_events (visitor_id, step) values ('visitor-1', 'signup')`,
      `insert into funnel_events (visitor_id, step) values ('visitor-1', 'signup')`,
    ]);

    // The compound index must NOT reject a different step for the same visitor.
    await client.query('savepoint distinct_step');
    try {
      await client.query(
        `insert into funnel_events (visitor_id, step) values ('visitor-2', 'signup')`,
      );
      await client.query(
        `insert into funnel_events (visitor_id, step) values ('visitor-2', 'badge_copy')`,
      );
      record('funnel_events allows a second distinct step per visitor', true);
    } catch (error) {
      record(
        'funnel_events allows a second distinct step per visitor',
        false,
        `rejected a legitimate row: ${(error as Error).message}`,
      );
    } finally {
      await client.query('rollback to savepoint distinct_step');
    }
  } finally {
    // Always roll back: verification must never mutate the target database.
    await client.query('rollback');
    await client.end();
  }

  const failed = results.filter((result) => !result.ok);

  for (const result of results) {
    const mark = result.ok ? 'ok  ' : 'FAIL';
    console.log(`[verify] ${mark} ${result.label}${result.detail ? ` — ${result.detail}` : ''}`);
  }

  console.log(`\n[verify] ${results.length - failed.length}/${results.length} assertions passed`);

  if (failed.length > 0) {
    throw new Error(`${failed.length} assertion(s) failed — do not ship this migration.`);
  }
}

verify()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error('[verify] failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
