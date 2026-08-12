import { createPrescreenTicket, verifyPrescreenTicket } from '@saasgrow/notifications';
import { Router } from 'express';
import { z } from 'zod';

import { requireSession } from '../lib/auth';
import { recordEvent } from '../lib/events';
import { badRequest, clientIp, handler } from '../lib/http';
import { db } from '../lib/payload';
import { NEUTRAL_REJECTION_MESSAGE, prescreen } from '../lib/prescreen';
import { checkDailyQuota } from '../lib/quotas';
import { rateLimit } from '../lib/rateLimit';

export const submitRouter = Router();

const submissionSchema = z.object({
  name: z.string().min(2).max(120),
  url: z.string().url().max(500),
  tagline: z.string().min(4).max(100),
  description: z.string().min(20).max(320),
  category: z.string().min(1).max(120),
  pricing: z.enum(['free', 'freemium', 'paid']),
});

function secret(): string {
  return process.env.PAYLOAD_SECRET ?? '';
}

async function resolveCategoryId(slug: string): Promise<string | number | null> {
  const payload = await db();
  const found = await payload.find({
    collection: 'categories',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
  });
  return (found.docs[0]?.id as string | number | undefined) ?? null;
}

submitRouter.post(
  '/prescreen',
  requireSession,
  handler(async (req, res) => {
    const parsed = submissionSchema.safeParse(req.body);
    if (!parsed.success) {
      return badRequest(res, parsed.error.issues[0]?.message ?? 'Check the form and try again.');
    }

    const email = req.accountEmail as string;

    const limited = rateLimit(`prescreen:ip:${clientIp(req)}`, 20, 60 * 60);
    if (!limited.allowed) {
      res.status(429).json({ error: 'Too many submissions. Try again later.' });
      return;
    }

    const quota = await checkDailyQuota(email);
    if (!quota.allowed) {
      res.status(429).json({
        error:
          quota.scope === 'email'
            ? "You've used today's submission. You can submit another tomorrow."
            : "We've hit today's submission limit across the site. Please try again tomorrow.",
        scope: quota.scope,
      });
      return;
    }

    const categoryId = await resolveCategoryId(parsed.data.category);
    if (!categoryId) return badRequest(res, 'Choose a category from the list.');

    const decision = await prescreen(parsed.data);

    if (decision.outcome === 'reject') {
      const payload = await db();

      // Burning the attempt IS this row. Quotas count rows, so a rejection has to leave
      // one behind or the gate can be retried indefinitely within the same day.
      const rejected = await payload.create({
        collection: 'tools',
        data: {
          name: parsed.data.name,
          url: parsed.data.url,
          tagline: parsed.data.tagline,
          category: categoryId,
          pricing: parsed.data.pricing,
          status: 'rejected',
          curated: false,
          submitted_email: email,
          ai_score: decision.review.score,
          ai_review: decision.review as unknown as Record<string, unknown>,
        },
      });

      await recordEvent(rejected.id, 'prescreen_rejected', {
        actor: 'system',
        // Submitter-visible: neutral, no number.
        message: NEUTRAL_REJECTION_MESSAGE,
        // Admin-only: everything that explains the decision.
        data: {
          reason: decision.reason,
          score: decision.review.score,
          threshold: Number(process.env.PRESCREEN_THRESHOLD ?? 55),
          all_scores: decision.scores,
          policy_flag: decision.review.policy_flag,
          degraded: decision.degraded,
          rationale: decision.review.rationale,
        },
      });

      res.status(422).json({ ok: false, message: NEUTRAL_REJECTION_MESSAGE });
      return;
    }

    // Short-TTL ticket bound to (email, url), carrying the review that was produced.
    // finalize requires it, so the gate cannot be skipped by calling finalize directly.
    const ticket = createPrescreenTicket(email, parsed.data.url, decision.review, secret());

    res.json({ ok: true, ticket });
  }),
);

submitRouter.post(
  '/finalize',
  requireSession,
  handler(async (req, res) => {
    const parsed = submissionSchema.extend({ ticket: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) return badRequest(res, 'Missing submission details.');

    const email = req.accountEmail as string;
    const { ticket, ...submission } = parsed.data;

    const verified = verifyPrescreenTicket(ticket, email, submission.url, secret());
    if (!verified) {
      res.status(403).json({ error: 'This submission needs to be checked again.' });
      return;
    }

    const quota = await checkDailyQuota(email);
    if (!quota.allowed) {
      res.status(429).json({ error: "You've used today's submission." });
      return;
    }

    const categoryId = await resolveCategoryId(submission.category);
    if (!categoryId) return badRequest(res, 'Choose a category from the list.');

    const review = verified.review as { score?: number } | null;
    const payload = await db();

    const created = await payload.create({
      collection: 'tools',
      data: {
        name: submission.name,
        url: submission.url,
        tagline: submission.tagline,
        category: categoryId,
        pricing: submission.pricing,
        // Pending until the badge is verified; the badge step is what publishes it.
        status: 'pending',
        tier: 'free',
        curated: false,
        badge_verified: false,
        submitted_email: email,
        ai_score: review?.score ?? null,
        ai_review: verified.review as Record<string, unknown>,
      },
    });

    await recordEvent(created.id, 'submitted', {
      actor: 'maker',
      message: 'Submission received. Add your badge to publish the listing.',
    });

    res.json({
      ok: true,
      slug: (created as { slug?: string }).slug,
      status: 'pending',
    });
  }),
);
