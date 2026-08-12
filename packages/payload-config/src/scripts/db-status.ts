import { Client } from 'pg';

/**
 * Read-only snapshot of the database.
 *
 *   pnpm --filter @saasgrow/payload-config db:status
 *
 * Never prints the connection string — only the host, so it is safe to paste into an
 * issue or share in a terminal recording.
 */

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not set.');

  const client = new Client({ connectionString });
  await client.connect();

  try {
    const { hostname } = new URL(connectionString);
    const version = await client.query<{ v: string }>('select version() as v');
    console.log(`host    : ${hostname}`);
    console.log(`server  : ${version.rows[0]?.v.split(',')[0]}`);

    const migrations = await client.query<{ name: string; batch: number }>(
      'select name, batch from payload_migrations order by id',
    );
    console.log('\nmigrations:');
    for (const row of migrations.rows) {
      console.log(`  ${row.batch === -1 ? 'DEV-PUSH!' : `batch ${row.batch}`}  ${row.name}`);
    }

    console.log('\nrow counts:');
    for (const table of ['users', 'accounts', 'categories', 'tools', 'submission_events', 'funnel_events', 'media']) {
      const result = await client.query<{ n: number }>(`select count(*)::int as n from "${table}"`);
      console.log(`  ${table.padEnd(18)} ${result.rows[0]?.n ?? 0}`);
    }

    const tools = await client.query<{
      slug: string;
      status: string;
      curated: boolean | null;
      link_rel: string | null;
    }>('select slug, status, curated, link_rel from tools order by slug');

    if (tools.rows.length > 0) {
      console.log('\ntools:');
      for (const row of tools.rows) {
        console.log(
          `  ${(row.slug ?? '').padEnd(22)} ${row.status.padEnd(10)} ` +
            `curated=${String(row.curated).padEnd(5)} link_rel=${row.link_rel}`,
        );
      }

      // The link-policy hook must hold in the database, not just in application code.
      const leaked = tools.rows.filter((r) => r.curated === true && r.link_rel !== 'nofollow');
      console.log(
        leaked.length === 0
          ? '\nlink policy: OK — every curated tool is nofollow'
          : `\nlink policy: VIOLATED by ${leaked.map((r) => r.slug).join(', ')}`,
      );
      if (leaked.length > 0) process.exitCode = 1;
    }
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
