import { Router } from 'express';
import { z } from 'zod';

import { badRequest, handler } from '../lib/http';
import { db } from '../lib/payload';

export const funnelRouter = Router();

const STEPS = ['cta_click', 'signup', 'form_complete', 'badge_copy', 'badge_verify'] as const;

/**
 * Records one funnel step for one visitor.
 *
 * The compound unique index on (visitor_id, step) is the dedupe guarantee — a duplicate
 * insert raises and is swallowed here. The client's localStorage suppression only saves
 * the round trip; it is not trusted, because a cleared cache, a second device, or a
 * hand-crafted request all bypass it.
 */
funnelRouter.post(
  '/',
  handler(async (req, res) => {
    const parsed = z
      .object({
        visitor_id: z.string().min(8).max(64),
        step: z.enum(STEPS),
        email: z.string().email().max(254).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) return badRequest(res, 'Bad funnel event.');

    const payload = await db();

    try {
      await payload.create({
        collection: 'funnel_events',
        data: {
          visitor_id: parsed.data.visitor_id,
          step: parsed.data.step,
          ...(parsed.data.email ? { email: parsed.data.email.toLowerCase() } : {}),
        },
      });
    } catch {
      // Already recorded for this visitor. Idempotent by design — nothing to report.
    }

    res.json({ ok: true });
  }),
);

/**
 * Attaches an email to a visitor's earlier anonymous rows at signup, so the funnel can
 * be read either anonymously or attributed without double-counting anyone.
 */
export async function backfillFunnelEmail(visitorId: string, email: string): Promise<void> {
  const payload = await db();

  const rows = await payload.find({
    collection: 'funnel_events',
    where: { and: [{ visitor_id: { equals: visitorId } }, { email: { exists: false } }] },
    limit: 100,
    depth: 0,
  });

  for (const row of rows.docs) {
    await payload.update({
      collection: 'funnel_events',
      id: row.id,
      data: { email: email.toLowerCase() },
    });
  }
}
