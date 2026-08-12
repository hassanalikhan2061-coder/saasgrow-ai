import { badgeUnpublishedEmail, badgeWarningEmail } from '@saasgrow/notifications';

import { checkBadge } from '../lib/badge';
import { send } from '../lib/email';
import { recordEvent } from '../lib/events';
import { db } from '../lib/payload';

const GRACE_DAYS = 7;
const WARN_AT_STREAK = 2;

function siteHost(): string {
  return new URL(process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321').host;
}

function siteUrl(path = ''): string {
  return new URL(path, process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321').toString();
}

export type JobSummary = Record<string, number>;

/**
 * Daily badge lifecycle.
 *
 * found            → verified, streak reset
 * missing, streak 2 → warning email + 7-day grace
 * missing past grace → unpublish + email
 *
 * Uses the same checkBadge() as the interactive endpoint. Curated tools are skipped
 * entirely: an editorial import never earned a dofollow link and was never asked for a
 * badge, so checking one would unpublish listings that were never the maker's to place.
 */
export async function badgeDaily(): Promise<JobSummary> {
  const payload = await db();
  const summary: JobSummary = { checked: 0, found: 0, warned: 0, unpublished: 0 };

  const tools = await payload.find({
    collection: 'tools',
    where: {
      and: [{ curated: { equals: false } }, { status: { equals: 'approved' } }],
    },
    limit: 500,
    depth: 0,
  });

  for (const doc of tools.docs) {
    const tool = doc as Record<string, unknown>;
    const id = tool.id as string | number;
    summary.checked = (summary.checked ?? 0) + 1;

    const result = await checkBadge({
      toolUrl: String(tool.url ?? ''),
      slug: String(tool.slug ?? ''),
      siteHost: siteHost(),
      // Cheaper than the interactive check by design — see checkBadge.
      deep: false,
    });

    if (result.found) {
      summary.found = (summary.found ?? 0) + 1;
      await payload.update({
        collection: 'tools',
        id,
        data: {
          badge_verified: true,
          badge_render_mode: result.mode,
          badge_last_seen: new Date().toISOString(),
          badge_missing_streak: 0,
          badge_warned_at: null,
        },
      });
      continue;
    }

    const streak = Number(tool.badge_missing_streak ?? 0) + 1;
    const warnedAt = tool.badge_warned_at ? Date.parse(String(tool.badge_warned_at)) : null;

    // Past the grace period → unpublish. The link-policy hook drops link_rel back to
    // nofollow as a consequence of badge_verified going false.
    if (warnedAt && Date.now() - warnedAt > GRACE_DAYS * 24 * 60 * 60 * 1000) {
      await payload.update({
        collection: 'tools',
        id,
        data: {
          status: 'needs_changes',
          badge_verified: false,
          badge_missing_streak: streak,
        },
      });

      await recordEvent(id, 'unpublished', {
        actor: 'system',
        message: 'Listing unpublished — we could not find your badge.',
        data: { streak, checked: result.checked },
      });

      const email = tool.submitted_email as string | undefined;
      if (email) {
        await send(email, badgeUnpublishedEmail(String(tool.name ?? ''), siteUrl('/dashboard')));
      }

      summary.unpublished = (summary.unpublished ?? 0) + 1;
      continue;
    }

    const shouldWarn = streak >= WARN_AT_STREAK && !warnedAt;

    await payload.update({
      collection: 'tools',
      id,
      data: {
        badge_missing_streak: streak,
        ...(shouldWarn ? { badge_warned_at: new Date().toISOString() } : {}),
      },
    });

    if (shouldWarn) {
      await recordEvent(id, 'badge_warned', {
        actor: 'system',
        message: `We can't find your badge. You have ${GRACE_DAYS} days to restore it.`,
        data: { streak },
      });

      const email = tool.submitted_email as string | undefined;
      if (email) {
        await send(
          email,
          badgeWarningEmail(
            String(tool.name ?? ''),
            siteUrl(`/tools/${String(tool.slug ?? '')}`),
            siteUrl('/dashboard'),
          ),
        );
      }

      summary.warned = (summary.warned ?? 0) + 1;
    }
  }

  return summary;
}

/** Daily link-health sweep. Records status only — it never unpublishes on its own. */
export async function deadLinkDaily(): Promise<JobSummary> {
  const payload = await db();
  const summary: JobSummary = { checked: 0, failing: 0 };

  const tools = await payload.find({
    collection: 'tools',
    where: { status: { equals: 'approved' } },
    limit: 500,
    depth: 0,
  });

  for (const doc of tools.docs) {
    const tool = doc as Record<string, unknown>;
    summary.checked = (summary.checked ?? 0) + 1;

    let status = 0;
    try {
      const response = await fetch(String(tool.url ?? ''), {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(10_000),
      });
      status = response.status;
    } catch {
      status = 0;
    }

    const healthy = status >= 200 && status < 400;
    const streak = healthy ? 0 : Number(tool.url_failing_streak ?? 0) + 1;
    if (!healthy) summary.failing = (summary.failing ?? 0) + 1;

    await payload.update({
      collection: 'tools',
      id: tool.id as string | number,
      data: {
        url_last_checked_at: new Date().toISOString(),
        url_last_status: status,
        url_failing_streak: streak,
      },
    });
  }

  return summary;
}

/**
 * Weekly index drip: releases noindex'd curated pages in batches, highest search_volume
 * first. Only meaningful if the noindex launch lever is being used.
 */
export async function indexDripWeekly(): Promise<JobSummary> {
  const payload = await db();
  const batch = Number(process.env.INDEX_DRIP_BATCH ?? 25);

  const candidates = await payload.find({
    collection: 'tools',
    where: {
      and: [
        { noindex: { equals: true } },
        { curated: { equals: true } },
        { status: { equals: 'approved' } },
      ],
    },
    sort: '-search_volume',
    limit: batch,
    depth: 0,
  });

  for (const doc of candidates.docs) {
    await payload.update({
      collection: 'tools',
      id: doc.id,
      data: { noindex: false },
    });
  }

  return { released: candidates.docs.length, batch };
}

export const JOBS = {
  'badge-daily': badgeDaily,
  'dead-link-daily': deadLinkDaily,
  'index-drip-weekly': indexDripWeekly,
} as const;

export type JobName = keyof typeof JOBS;
