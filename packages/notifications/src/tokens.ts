import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * HMAC-signed tokens.
 *
 * Format is `base64url(payload).base64url(signature)`. Everything is signed with
 * PAYLOAD_SECRET, so the API and the CMS must hold the identical value.
 *
 * ⚠️ The token payload shapes are deliberately DISJOINT. A founder session is
 * `{ email, exp }`; an admin session is `{ e, exp, adm: 1 }`. Different field names mean
 * a founder token can never be mis-read as an admin token even if verification is called
 * with the wrong expectation — the required fields simply are not there. Never
 * "harmonise" these shapes.
 *
 * Web and API are different origins, so these travel as Bearer tokens in localStorage
 * rather than as cookies.
 */

const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;
const TICKET_TTL_SECONDS = 30 * 60;

export type SessionToken = { email: string; exp: number };
export type AdminToken = { e: string; exp: number; adm: 1 };

export type PrescreenTicket = {
  /** Bound to the exact submission that was judged. */
  email: string;
  url: string;
  exp: number;
  /** The review belonging to the median run — the copy that was judged. */
  review: unknown;
};

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

export function encodeToken(payload: object, secret: string): string {
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(body, secret)}`;
}

/**
 * Verifies signature and expiry. Returns null on any failure — callers get a single
 * "not valid" answer rather than distinguishable errors that would leak whether a token
 * was well-formed, correctly signed, or merely expired.
 */
export function decodeToken<T extends { exp: number }>(token: string, secret: string): T | null {
  if (!secret) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [body, signature] = parts as [string, string];
  const expected = sign(body, secret);

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  let payload: T;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }

  if (typeof payload?.exp !== 'number' || payload.exp < nowSeconds()) return null;

  return payload;
}

/* ── Founder sessions ─────────────────────────────────────────────────────── */

export function createSessionToken(email: string, secret: string): string {
  const payload: SessionToken = {
    email: email.toLowerCase(),
    exp: nowSeconds() + SEVEN_DAYS_SECONDS,
  };
  return encodeToken(payload, secret);
}

export function verifySessionToken(token: string, secret: string): SessionToken | null {
  const payload = decodeToken<SessionToken>(token, secret);
  // An admin token has no `email` field, so it can never satisfy this check.
  if (!payload || typeof payload.email !== 'string') return null;
  return payload;
}

/* ── Admin sessions ───────────────────────────────────────────────────────── */

export function createAdminToken(email: string, secret: string): string {
  const payload: AdminToken = {
    e: email.toLowerCase(),
    exp: nowSeconds() + SEVEN_DAYS_SECONDS,
    adm: 1,
  };
  return encodeToken(payload, secret);
}

export function verifyAdminToken(token: string, secret: string): AdminToken | null {
  const payload = decodeToken<AdminToken>(token, secret);
  // Requires both `adm: 1` and `e` — a founder session token has neither.
  if (!payload || payload.adm !== 1 || typeof payload.e !== 'string') return null;
  return payload;
}

/* ── Prescreen tickets ────────────────────────────────────────────────────── */

/**
 * Short-TTL proof that this exact (email, url) pair passed the prescreen, carrying the
 * review that was produced. Finalize REQUIRES a valid ticket, so the gate cannot be
 * bypassed by calling finalize directly.
 */
export function createPrescreenTicket(
  email: string,
  url: string,
  review: unknown,
  secret: string,
): string {
  const payload: PrescreenTicket = {
    email: email.toLowerCase(),
    url,
    review,
    exp: nowSeconds() + TICKET_TTL_SECONDS,
  };
  return encodeToken(payload, secret);
}

export function verifyPrescreenTicket(
  token: string,
  email: string,
  url: string,
  secret: string,
): PrescreenTicket | null {
  const payload = decodeToken<PrescreenTicket>(token, secret);
  if (!payload) return null;

  // The binding is the point: a ticket earned for one submission must not authorise
  // publishing a different one.
  if (payload.email !== email.toLowerCase() || payload.url !== url) return null;

  return payload;
}
