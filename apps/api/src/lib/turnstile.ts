/**
 * Cloudflare Turnstile verification.
 *
 * ⚠️ DEPLOY ORDER, FOREVER: ship the web build carrying PUBLIC_TURNSTILE_SITE_KEY BEFORE
 * setting TURNSTILE_SECRET_KEY on this service. With the secret set and no widget
 * rendering, the page produces no token and every signup fails.
 *
 * With no secret configured this is a no-op pass, which is what lets the whole signup
 * flow be exercised locally with an empty .env.
 */
export async function verifyTurnstile(token: string | undefined, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;

  if (!token) return false;

  try {
    const body = new URLSearchParams({ secret, response: token, remoteip: ip });

    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) return false;

    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    // Fail CLOSED. Unlike the scorer, this is an anti-abuse control: if we cannot verify
    // the challenge we do not know the caller is human, and a signup is cheap to retry.
    return false;
  }
}
