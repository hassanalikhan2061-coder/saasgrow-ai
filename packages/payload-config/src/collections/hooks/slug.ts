import type { BasePayload, CollectionBeforeValidateHook, CollectionSlug } from 'payload';

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Finds the first unused slug in the `base`, `base-2`, `base-3` … sequence.
 *
 * This is a convenience, not a correctness guarantee: two concurrent creates can both
 * read the same gap and pick the same candidate. The unique index on the column is what
 * actually prevents a duplicate; this loop only keeps the common case from hitting it.
 */
async function findFreeSlug(
  payload: BasePayload,
  collection: CollectionSlug,
  base: string,
  selfId: string | number | undefined,
): Promise<string> {
  for (let suffix = 1; suffix <= 200; suffix += 1) {
    const candidate = suffix === 1 ? base : `${base}-${suffix}`;

    const existing = await payload.find({
      collection,
      where: { slug: { equals: candidate } },
      limit: 1,
      depth: 0,
      pagination: false,
    });

    const takenByAnother = existing.docs.some((doc) => doc.id !== selfId);
    if (!takenByAnother) return candidate;
  }

  return `${base}-${Date.now()}`;
}

/**
 * Slug policy, which differs by who supplied the slug:
 *
 *   - auto-generated (from the source field) → DE-DUPLICATE silently: `acme` → `acme-2`
 *   - explicitly typed by an editor          → normalise only, and let a conflict ERROR
 *
 * Silently rewriting a slug an editor typed would move a page they were deliberately
 * targeting, so a collision there has to surface rather than resolve itself.
 */
function makeSlugHook(
  collection: CollectionSlug,
  sourceField: string,
): CollectionBeforeValidateHook {
  return async ({ data, operation, originalDoc, req }) => {
    if (!data) return data;

    const supplied = typeof data.slug === 'string' ? data.slug.trim() : '';

    if (supplied) {
      const normalised = slugify(supplied);
      // Unchanged from what is already stored: nothing to check.
      if (originalDoc?.slug === normalised) return data;
      data.slug = normalised;
      return data;
    }

    // An existing document keeps its slug; regenerating it on every rename would break
    // links and lose whatever ranking the page had.
    if (operation === 'update' && originalDoc?.slug) return data;

    const source = data[sourceField];
    const base = slugify(typeof source === 'string' ? source : '');
    if (!base) return data;

    data.slug = await findFreeSlug(req.payload, collection, base, originalDoc?.id);
    return data;
  };
}

export const ensureToolSlug = makeSlugHook('tools', 'name');
export const ensurePostSlug = makeSlugHook('posts', 'title');
