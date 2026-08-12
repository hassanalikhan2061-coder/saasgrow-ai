import { verifyAdminToken, verifySessionToken } from '@saasgrow/notifications';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import { bearerToken } from './http';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      accountEmail?: string;
      adminEmail?: string;
    }
  }
}

/**
 * Founder session. Rejects anything that is not a founder token — including a valid
 * admin token, because the two payload shapes are disjoint by design.
 */
export const requireSession: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  const token = bearerToken(req);
  const secret = process.env.PAYLOAD_SECRET ?? '';
  const payload = token ? verifySessionToken(token, secret) : null;

  if (!payload) {
    res.status(401).json({ error: 'Sign in to continue.' });
    return;
  }

  req.accountEmail = payload.email;
  next();
};

/** Staff session. A founder token can never satisfy this. */
export const requireAdmin: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  const token = bearerToken(req);
  const secret = process.env.PAYLOAD_SECRET ?? '';
  const payload = token ? verifyAdminToken(token, secret) : null;

  if (!payload) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }

  req.adminEmail = payload.e;
  next();
};

/**
 * Cron trigger guard. Compared against CRON_SECRET; when that is unset the endpoint is
 * refused outright rather than left open — an unauthenticated job trigger in production
 * is worse than a job that cannot be triggered by hand.
 */
export const requireCronSecret: RequestHandler = (req, res, next) => {
  const configured = process.env.CRON_SECRET?.trim();

  if (!configured) {
    res.status(503).json({ error: 'CRON_SECRET is not configured.' });
    return;
  }

  if (req.header('x-cron-secret') !== configured) {
    res.status(401).json({ error: 'Bad cron secret.' });
    return;
  }

  next();
};
