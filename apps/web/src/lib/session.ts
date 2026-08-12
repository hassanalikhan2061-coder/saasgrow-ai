import { API_URL } from './env';

/**
 * Client-side session handling.
 *
 * Web and API are different origins in production, so there are no cookies — the token
 * lives in localStorage under one key and travels as a Bearer header.
 */

const TOKEN_KEY = 'sg_token';
const EMAIL_KEY = 'sg_email';
const UTM_KEY = 'sg_utm';
const VISITOR_KEY = 'sg_visitor';

/**
 * ⚠️ Fired whenever the token is set or cleared.
 *
 * Without this, arriving from a magic link or finishing sign-in leaves the nav's account
 * widget showing "Sign in" to a signed-in user: the widget hydrated before the token was
 * written and has no reason to look again. Every writer of the token dispatches this,
 * and the widget re-reads on it.
 */
export const SESSION_EVENT = 'sg:session';

export function getToken(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getEmail(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(EMAIL_KEY);
}

export function setSession(token: string, email: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(EMAIL_KEY, email);
  window.dispatchEvent(new CustomEvent(SESSION_EVENT));
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EMAIL_KEY);
  window.dispatchEvent(new CustomEvent(SESSION_EVENT));
}

/** Stable per-browser id used to dedupe funnel steps. */
export function visitorId(): string {
  let id = localStorage.getItem(VISITOR_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, id);
  }
  return id;
}

export type Utm = { utm_source?: string; utm_medium?: string; utm_campaign?: string };

/**
 * First-touch attribution. Captured on landing and never overwritten — a maker who first
 * arrived through a campaign keeps that attribution even if they convert later via a
 * direct visit.
 */
export function captureUtm(): Utm {
  const stored = localStorage.getItem(UTM_KEY);
  if (stored) {
    try {
      return JSON.parse(stored) as Utm;
    } catch {
      /* fall through and re-capture */
    }
  }

  const params = new URLSearchParams(window.location.search);
  const captured: Utm = {};
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign'] as const) {
    const value = params.get(key);
    if (value) captured[key] = value.slice(0, 128);
  }

  if (Object.keys(captured).length > 0) {
    localStorage.setItem(UTM_KEY, JSON.stringify(captured));
  }

  return captured;
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<{ status: number; data: T | null }> {
  const token = options.auth === false ? null : getToken();

  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  let data: T | null = null;
  try {
    data = (await response.json()) as T;
  } catch {
    /* empty body */
  }

  return { status: response.status, data };
}

/**
 * Records a funnel step. localStorage suppression here only saves a round trip — the
 * compound unique index in Postgres is what actually guarantees one row per step.
 */
export async function trackFunnel(step: string): Promise<void> {
  const key = `sg_funnel_${step}`;
  if (localStorage.getItem(key)) return;
  localStorage.setItem(key, '1');

  const email = getEmail();
  await api('/funnel', {
    method: 'POST',
    auth: false,
    body: { visitor_id: visitorId(), step, ...(email ? { email } : {}) },
  }).catch(() => undefined);
}
