import { getPayload } from 'payload';

import config from '../index';

/**
 * Creates (or updates) a staff user for the Payload admin and the site's admin console.
 *
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='…' pnpm --filter @saasgrow/payload-config create-admin
 *
 * Both values are REQUIRED and have no defaults. A convenience default here would be a
 * well-known credential that follows the repository into whatever database it is next
 * pointed at — including a production one.
 */
async function main(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must both be set.');
  }

  if (password.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters.');
  }

  const payload = await getPayload({ config });

  const existing = await payload.find({
    collection: 'users',
    where: { email: { equals: email } },
    limit: 1,
    depth: 0,
  });

  if (existing.docs[0]) {
    await payload.update({
      collection: 'users',
      id: existing.docs[0].id,
      data: { password },
    });
    console.log(`[admin] password reset for ${email}`);
  } else {
    await payload.create({ collection: 'users', data: { email, password } });
    console.log(`[admin] created ${email}`);
  }
}

main()
  .then(() => {
    process.exitCode = 0;
  })
  .catch((error: unknown) => {
    console.error('[admin] failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => {
    process.stdout.write('', () => process.exit(process.exitCode ?? 0));
  });
