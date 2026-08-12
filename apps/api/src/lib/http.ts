import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** Wraps an async handler so a rejected promise reaches Express's error handler. */
export function handler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}

/**
 * Client IP.
 *
 * Behind Cloudflare and Railway the socket address is a proxy, so the forwarded headers
 * are what identify a caller. This feeds rate limiting only — never authorisation — so a
 * spoofed header costs an attacker their own bucket, nothing more.
 */
export function clientIp(req: Request): string {
  const cf = req.header('cf-connecting-ip');
  if (cf) return cf;

  const forwarded = req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown';

  return req.ip ?? 'unknown';
}

/** Two-letter country from the Cloudflare edge, when present. */
export function requestCountry(req: Request): string | undefined {
  return req.header('cf-ipcountry')?.toUpperCase() || undefined;
}

export function bearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header?.toLowerCase().startsWith('bearer ')) return null;
  return header.slice(7).trim() || null;
}

export function badRequest(res: Response, message: string): void {
  res.status(400).json({ error: message });
}
