import { Router } from 'express';
import { z } from 'zod';

import { requireSession } from '../lib/auth';
import { recordEvent } from '../lib/events';
import { badRequest, handler } from '../lib/http';
import { db } from '../lib/payload';
import { NEUTRAL_REJECTION_MESSAGE, prescreen } from '../lib/prescreen';

export const dashboardRouter = Router();

/**
 * Everything a maker is allowed to see about their own submission.
 *
 * ⚠️ Note what is NOT projected: ai_score, ai_review, and submission_events.data. A free
 * submitter never sees a score, so the projection is explicit rather than a spread of
 * the stored document — a `...tool` here would leak the score the first time someone
 * added a field.
 */
type MakerTool = {
  slug: string;
  name: string;
  url: string;
  tagline: string | null;
  status: string;
  badge_verified: boolean;
  badge_render_mode: string | null;
  listed_at: string | null;
  created_at: string;
  timeline: { type: string; message: string | null; at: string }[];
};

dashboardRouter.get(
  '/tools',
  requireSession,
  handler(async (req, res) => {
    const email = req.accountEmail as string;
    const payload = await db();

    const tools = await payload.find({
      collection: 'tools',
      where: { submitted_email: { equals: email } },
      sort: '-createdAt',
      limit: 50,
      depth: 0,
    });

    const result: MakerTool[] = [];

    for (const doc of tools.docs) {
      const tool = doc as Record<string, unknown>;

      const events = await payload.find({
        collection: 'submission_events',
        where: { tool: { equals: tool.id } },
        sort: 'createdAt',
        limit: 50,
        depth: 0,
      });

      result.push({
        slug: String(tool.slug ?? ''),
        name: String(tool.name ?? ''),
        url: String(tool.url ?? ''),
        tagline: (tool.tagline as string | null) ?? null,
        status: String(tool.status ?? 'pending'),
        badge_verified: Boolean(tool.badge_verified),
        badge_render_mode: (tool.badge_render_mode as string | null) ?? null,
        listed_at: (tool.listed_at as string | null) ?? null,
        created_at: String(tool.createdAt ?? ''),
        timeline: events.docs.map((event) => {
          const row = event as Record<string, unknown>;
          return {
            type: String(row.type ?? ''),
            // `message` only. `data` holds scores and thresholds and stays server-side.
            message: (row.message as string | null) ?? null,
            at: String(row.createdAt ?? ''),
          };
        }),
      });
    }

    res.json({ tools: result });
  }),
);

/**
 * Editing the copy re-runs the same gate.
 *
 * The listing that gets published must be the copy that was judged, so changing the
 * url, tagline or description sends the submission back through prescreen rather than
 * quietly updating a live page.
 */
dashboardRouter.post(
  '/tools/:slug/edit',
  requireSession,
  handler(async (req, res) => {
    const parsed = z
      .object({
        url: z.string().url().max(500),
        tagline: z.string().min(4).max(100),
        description: z.string().min(20).max(320),
      })
      .safeParse(req.body);

    if (!parsed.success) return badRequest(res, 'Check the fields and try again.');

    const email = req.accountEmail as string;
    const payload = await db();

    const found = await payload.find({
      collection: 'tools',
      where: {
        and: [{ slug: { equals: req.params.slug } }, { submitted_email: { equals: email } }],
      },
      limit: 1,
      depth: 1,
    });

    const tool = found.docs[0] as Record<string, unknown> | undefined;
    if (!tool) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    const category = tool.category as { slug?: string } | null;

    const decision = await prescreen({
      name: String(tool.name ?? ''),
      url: parsed.data.url,
      tagline: parsed.data.tagline,
      description: parsed.data.description,
      category: category?.slug ?? '',
      pricing: (tool.pricing as 'free' | 'freemium' | 'paid') ?? 'free',
    });

    if (decision.outcome === 'reject') {
      await recordEvent(tool.id as string | number, 'prescreen_rejected', {
        actor: 'system',
        message: NEUTRAL_REJECTION_MESSAGE,
        data: { reason: decision.reason, score: decision.review.score, scores: decision.scores },
      });

      res.status(422).json({ ok: false, message: NEUTRAL_REJECTION_MESSAGE });
      return;
    }

    await payload.update({
      collection: 'tools',
      id: tool.id as string | number,
      data: {
        url: parsed.data.url,
        tagline: parsed.data.tagline,
        ai_score: decision.review.score,
        ai_review: decision.review as unknown as Record<string, unknown>,
      },
    });

    await recordEvent(tool.id as string | number, 'edited', {
      actor: 'maker',
      message: 'Details updated.',
    });

    res.json({ ok: true });
  }),
);
