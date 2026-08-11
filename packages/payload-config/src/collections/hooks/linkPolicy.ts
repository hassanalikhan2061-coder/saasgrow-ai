import type { CollectionBeforeChangeHook } from 'payload';

/**
 * Link policy, enforced in data rather than trusted to callers.
 *
 * A dofollow link is EARNED: the maker submits the tool and verifies the badge on their
 * own site. Editorial imports never earn one, no matter how good the tool is.
 *
 *   curated (editorial import)          → nofollow, always
 *   user submission, badge unverified   → nofollow
 *   user submission, badge verified     → dofollow
 *   staff-set 'sponsored'               → left alone
 *
 * This lives here instead of in the importer or the verify endpoint because there are
 * several writers — the importer, the badge verify endpoint, the daily badge cron, and
 * the admin UI — and any one of them forgetting the rule would silently hand out a
 * dofollow link. One rule, applied on every write, cannot drift between callers.
 */
export const enforceLinkPolicy: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const linkRel = data.link_rel ?? originalDoc?.link_rel;

  // 'sponsored' is reserved for ad-labelled placements and is only ever set by staff.
  if (linkRel === 'sponsored') return data;

  const curated = data.curated ?? originalDoc?.curated ?? false;
  const badgeVerified = data.badge_verified ?? originalDoc?.badge_verified ?? false;

  data.link_rel = !curated && badgeVerified ? 'dofollow' : 'nofollow';

  return data;
};
