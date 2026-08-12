import { createAdminToken } from '@saasgrow/notifications';
import { Router } from 'express';
import { z } from 'zod';

import { requireAdmin } from '../lib/auth';
import { badRequest, clientIp, handler } from '../lib/http';
import { db } from '../lib/payload';
import { rateLimit } from '../lib/rateLimit';
import { startOfUtcDay } from '../lib/quotas';

export const adminRouter = Router();

/**
 * Staff login.
 *
 * Credentials are checked against the Payload `users` collection — there is no second
 * password store. What comes back is an ADMIN-shaped token ({e, exp, adm:1}), which no
 * founder session can imitate.
 */
adminRouter.post(
  '/login',
  handler(async (req, res) => {
    const parsed = z
      .object({ email: z.string().email(), password: z.string().min(1).max(200) })
      .safeParse(req.body);

    if (!parsed.success) return badRequest(res, 'Email and password are required.');

    const limited = rateLimit(`admin:ip:${clientIp(req)}`, 10, 15 * 60);
    if (!limited.allowed) {
      res.status(429).json({ error: 'Too many attempts.' });
      return;
    }

    const payload = await db();

    try {
      const result = await payload.login({
        collection: 'users',
        data: { email: parsed.data.email, password: parsed.data.password },
      });

      if (!result.user) throw new Error('no user');

      res.json({ token: createAdminToken(parsed.data.email, process.env.PAYLOAD_SECRET ?? '') });
    } catch {
      res.status(401).json({ error: 'Invalid credentials.' });
    }
  }),
);

adminRouter.get(
  '/stats',
  requireAdmin,
  handler(async (_req, res) => {
    const payload = await db();
    const since = startOfUtcDay().toISOString();

    const [tools, approved, pending, rejected, accounts, todaySubmissions] = await Promise.all([
      payload.count({ collection: 'tools' }),
      payload.count({ collection: 'tools', where: { status: { equals: 'approved' } } }),
      payload.count({ collection: 'tools', where: { status: { equals: 'pending' } } }),
      payload.count({ collection: 'tools', where: { status: { equals: 'rejected' } } }),
      payload.count({ collection: 'accounts' }),
      payload.count({
        collection: 'tools',
        where: {
          and: [{ curated: { equals: false } }, { createdAt: { greater_than_equal: since } }],
        },
      }),
    ]);

    const steps = ['cta_click', 'signup', 'form_complete', 'badge_copy', 'badge_verify'] as const;
    const funnel: Record<string, number> = {};
    for (const step of steps) {
      const count = await payload.count({
        collection: 'funnel_events',
        where: { step: { equals: step } },
      });
      funnel[step] = count.totalDocs;
    }

    res.json({
      tools: tools.totalDocs,
      approved: approved.totalDocs,
      pending: pending.totalDocs,
      rejected: rejected.totalDocs,
      accounts: accounts.totalDocs,
      submissions_today: todaySubmissions.totalDocs,
      funnel,
    });
  }),
);

/** Full submission view — staff DO see scores and the admin-only event data. */
adminRouter.get(
  '/submissions',
  requireAdmin,
  handler(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const payload = await db();

    const tools = await payload.find({
      collection: 'tools',
      ...(status ? { where: { status: { equals: status } } } : {}),
      sort: '-createdAt',
      limit: 100,
      depth: 0,
    });

    res.json({
      submissions: tools.docs.map((doc) => {
        const tool = doc as Record<string, unknown>;
        return {
          slug: tool.slug,
          name: tool.name,
          url: tool.url,
          status: tool.status,
          curated: tool.curated,
          badge_verified: tool.badge_verified,
          link_rel: tool.link_rel,
          submitted_email: tool.submitted_email,
          ai_score: tool.ai_score,
          policy_flag: (tool.ai_review as { policy_flag?: boolean } | null)?.policy_flag ?? false,
          created_at: tool.createdAt,
        };
      }),
    });
  }),
);

adminRouter.get(
  '/users',
  requireAdmin,
  handler(async (_req, res) => {
    const payload = await db();

    const accounts = await payload.find({
      collection: 'accounts',
      sort: '-createdAt',
      limit: 200,
      depth: 0,
    });

    res.json({
      users: accounts.docs.map((doc) => {
        const account = doc as Record<string, unknown>;
        return {
          email: account.email,
          name: account.name,
          verified: account.verified,
          country: account.country,
          signup_source: account.signup_source,
          // The campaign badge the admin console renders comes from utm_medium.
          utm_medium: account.utm_medium,
          utm_source: account.utm_source,
          utm_campaign: account.utm_campaign,
          created_at: account.createdAt,
          last_login_at: account.last_login_at,
        };
      }),
    });
  }),
);
