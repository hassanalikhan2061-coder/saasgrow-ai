import { getPayload } from 'payload';

import config from '../index';
import type { Tool } from '../payload-types';
import { seedCategories, seedTools } from './data';

/**
 * Idempotent seed: categories plus a few sample curated tools.
 *
 * Safe to run repeatedly — every record is matched by slug and updated in place, so a
 * second run changes nothing and never creates a duplicate.
 *
 *   pnpm seed
 */

/**
 * Minimal lexical document.
 *
 * The return type is pinned to Payload's generated shape so the literal unions it
 * requires (`format`, `direction`) are contextually typed rather than widened to
 * `string`, which would not satisfy it.
 */
function richText(text: string): NonNullable<Tool['description']> {
  return {
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr' as const,
      children: [
        {
          type: 'paragraph',
          format: '',
          indent: 0,
          version: 1,
          direction: 'ltr' as const,
          textFormat: 0,
          children: [
            {
              type: 'text',
              text,
              format: 0,
              style: '',
              mode: 'normal',
              detail: 0,
              version: 1,
            },
          ],
        },
      ],
    },
  };
}

/**
 * Sample tools are fictional. Letting them reach a production directory would mean
 * publishing listings for products that do not exist, so the seed refuses any database
 * that is not on this machine.
 */
function assertLocalDatabase(): void {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Point it at a local Postgres and retry.');
  }

  const { hostname } = new URL(connectionString);
  const isLocal = ['localhost', '127.0.0.1', '::1', 'host.docker.internal'].includes(hostname);

  if (!isLocal && process.env.SEED_ALLOW_REMOTE !== '1') {
    throw new Error(
      `Refusing to seed a non-local database (${hostname}). The sample tools are ` +
        'fictional. Set SEED_ALLOW_REMOTE=1 only if you genuinely intend this.',
    );
  }
}

async function seed(): Promise<void> {
  assertLocalDatabase();

  const payload = await getPayload({ config });

  const categoryIds = new Map<string, string | number>();

  for (const category of seedCategories) {
    const existing = await payload.find({
      collection: 'categories',
      where: { slug: { equals: category.slug } },
      limit: 1,
      depth: 0,
    });

    const current = existing.docs[0];

    if (current) {
      const updated = await payload.update({
        collection: 'categories',
        id: current.id,
        data: category,
      });
      categoryIds.set(category.slug, updated.id);
    } else {
      const created = await payload.create({ collection: 'categories', data: category });
      categoryIds.set(category.slug, created.id);
    }
  }

  console.log(`[seed] categories: ${categoryIds.size}`);

  let toolsWritten = 0;

  for (const tool of seedTools) {
    const categoryId = categoryIds.get(tool.categorySlug);
    if (!categoryId) {
      throw new Error(`Unknown category slug "${tool.categorySlug}" on tool "${tool.name}".`);
    }

    const data = {
      name: tool.name,
      slug: tool.slug,
      url: tool.url,
      tagline: tool.tagline,
      description: richText(tool.description),
      // Payload's generated type wants the relationship as a numeric id.
      category: Number(categoryId),
      pricing: tool.pricing,
      logo_bg: tool.logo_bg,
      status: 'approved' as const,
      tier: 'free' as const,
      // Editorial import: the link-policy hook forces nofollow on write regardless.
      curated: true,
      ai_score: tool.ai_score,
      search_volume: tool.search_volume,
      listed_at: new Date().toISOString(),
      noindex: false,
    };

    const existing = await payload.find({
      collection: 'tools',
      where: { slug: { equals: tool.slug } },
      limit: 1,
      depth: 0,
    });

    const current = existing.docs[0];

    if (current) {
      await payload.update({ collection: 'tools', id: current.id, data });
    } else {
      await payload.create({ collection: 'tools', data });
    }

    toolsWritten += 1;
  }

  console.log(`[seed] curated tools: ${toolsWritten}`);

  // Prove the link-policy hook rather than assume it: a curated tool must never come
  // back dofollow, whatever was written above.
  const curated = await payload.find({
    collection: 'tools',
    where: { curated: { equals: true } },
    limit: 100,
    depth: 0,
  });

  const leaked = curated.docs.filter((doc) => doc.link_rel !== 'nofollow');
  if (leaked.length > 0) {
    throw new Error(
      `Link policy violated: curated tools must be nofollow, but ${leaked.length} are not ` +
        `(${leaked.map((doc) => doc.slug).join(', ')}).`,
    );
  }

  console.log('[seed] link policy verified: all curated tools are nofollow');
  console.log('[seed] done');
}

/**
 * Set exitCode rather than calling process.exit(). Node's writes to a pipe are async,
 * and process.exit() discards whatever is still buffered — which makes a run that did
 * all its work look like a silent no-op when stdout is piped. Letting the process end
 * naturally flushes first.
 *
 * Payload holds an open pool, so exit explicitly once that is torn down.
 */
seed()
  .then(async () => {
    process.exitCode = 0;
  })
  .catch((error: unknown) => {
    console.error('[seed] failed:', error);
    process.exitCode = 1;
  })
  .finally(() => {
    // Flush stdout before letting the open DB pool keep the loop alive indefinitely.
    process.stdout.write('', () => process.exit(process.exitCode ?? 0));
  });
