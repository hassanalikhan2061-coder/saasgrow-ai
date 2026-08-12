import { listingPublishedEmail } from '@saasgrow/notifications';
import { Router } from 'express';
import { z } from 'zod';

import { requireSession } from '../lib/auth';
import { checkBadge } from '../lib/badge';
import { send } from '../lib/email';
import { recordEvent } from '../lib/events';
import { badRequest, clientIp, handler } from '../lib/http';
import { db } from '../lib/payload';
import { rateLimit } from '../lib/rateLimit';

export const badgeRouter = Router();

export function siteHost(): string {
  return new URL(process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321').host;
}

export function siteUrl(path = ''): string {
  return new URL(path, process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321').toString();
}

/**
 * Interactive badge verification.
 *
 * Uses the same checkBadge() the daily cron uses; only `deep` differs. On success the
 * listing publishes INSTANTLY — the maker put our badge on their site, so they should
 * see the result immediately rather than waiting for a review queue.
 */
badgeRouter.post(
  '/verify',
  requireSession,
  handler(async (req, res) => {
    const parsed = z.object({ slug: z.string().min(1).max(120) }).safeParse(req.body);
    if (!parsed.success) return badRequest(res, 'Which listing should we check?');

    const email = req.accountEmail as string;

    const limited = rateLimit(`badge:ip:${clientIp(req)}`, 30, 60 * 60);
    if (!limited.allowed) {
      res.status(429).json({ error: 'Too many checks. Try again shortly.' });
      return;
    }

    const payload = await db();
    const found = await payload.find({
      collection: 'tools',
      where: {
        and: [
          { slug: { equals: parsed.data.slug } },
          { submitted_email: { equals: email } },
        ],
      },
      limit: 1,
      depth: 0,
    });

    const tool = found.docs[0] as
      | { id: string | number; slug: string; name: string; url: string }
      | undefined;

    if (!tool) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    const result = await checkBadge({
      toolUrl: tool.url,
      slug: tool.slug,
      siteHost: siteHost(),
      deep: true,
    });

    if (!result.found) {
      await recordEvent(tool.id, 'badge_missing', {
        actor: 'system',
        message: "We couldn't find the badge on your site yet.",
        data: { checked: result.checked },
      });

      res.status(404).json({
        ok: false,
        message:
          "We couldn't find the badge. Make sure it appears in your page's HTML source, then try again.",
        checked: result.checked,
      });
      return;
    }

    await payload.update({
      collection: 'tools',
      id: tool.id,
      data: {
        badge_verified: true,
        // Recorded, not punished: a JS-rendered badge is invisible to plain-HTML
        // crawlers, so we publish and nudge rather than refuse.
        badge_render_mode: result.mode,
        badge_last_seen: new Date().toISOString(),
        badge_missing_streak: 0,
        badge_warned_at: null,
        status: 'approved',
        listed_at: new Date().toISOString(),
      },
    });

    await recordEvent(tool.id, 'badge_verified', {
      actor: 'system',
      message: 'Badge verified — your listing is live.',
      data: { mode: result.mode, matchedUrl: result.matchedUrl },
    });
    await recordEvent(tool.id, 'published', { actor: 'system', message: "You're live." });

    // The published email takes a name and a URL. There is no score parameter to pass.
    await send(email, listingPublishedEmail(tool.name, siteUrl(`/tools/${tool.slug}`)));

    res.json({
      ok: true,
      status: 'approved',
      render_mode: result.mode,
      url: siteUrl(`/tools/${tool.slug}`),
    });
  }),
);
