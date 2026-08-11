/**
 * Provider selection for the zero-credential local story.
 *
 * Every adapter has a real provider and a local fallback. Which one runs is decided
 * here, from environment alone, so that a checkout with an empty .env boots and
 * exercises the same code paths the owner will run in production.
 *
 * Rule: an explicit *_PROVIDER value always wins; otherwise presence of the
 * credential selects the real provider. A configured provider whose credential is
 * missing degrades to the fallback rather than throwing at import time — an adapter
 * that throws on module load takes the whole API process down at boot.
 */

export type ScorerProviderName = 'claude' | 'mock';
export type EmailProviderName = 'resend' | 'log';

const clean = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

export function resolveScorerProvider(env: NodeJS.ProcessEnv = process.env): ScorerProviderName {
  const explicit = clean(env.SCORER_PROVIDER);
  if (explicit === 'mock') return 'mock';
  if (explicit === 'claude') return clean(env.ANTHROPIC_API_KEY) ? 'claude' : 'mock';
  return clean(env.ANTHROPIC_API_KEY) ? 'claude' : 'mock';
}

export function resolveEmailProvider(env: NodeJS.ProcessEnv = process.env): EmailProviderName {
  const explicit = clean(env.EMAIL_PROVIDER);
  if (explicit === 'log') return 'log';
  if (explicit === 'resend') return clean(env.EMAIL_API_KEY) ? 'resend' : 'log';
  return clean(env.EMAIL_API_KEY) ? 'resend' : 'log';
}

/** Turnstile server-side verification is a no-op pass when no secret is configured. */
export function turnstileEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(clean(env.TURNSTILE_SECRET_KEY));
}

/** The JS-render badge fallback needs BOTH values; either one missing keeps it inert. */
export function browserRenderEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(clean(env.CF_ACCOUNT_ID) && clean(env.CF_BROWSER_RENDER_TOKEN));
}
