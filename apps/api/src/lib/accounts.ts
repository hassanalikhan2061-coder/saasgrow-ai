import { db } from './payload';

export type SignupContext = {
  signup_source?: string | undefined;
  country?: string | undefined;
  utm_source?: string | undefined;
  utm_medium?: string | undefined;
  utm_campaign?: string | undefined;
};

type AccountRecord = {
  id: string | number;
  email: string;
  verified?: boolean | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  signup_source?: string | null;
  country?: string | null;
};

export async function findAccount(email: string): Promise<AccountRecord | null> {
  const payload = await db();
  const result = await payload.find({
    collection: 'accounts',
    where: { email: { equals: email.toLowerCase() } },
    limit: 1,
    depth: 0,
  });
  return (result.docs[0] as AccountRecord | undefined) ?? null;
}

/**
 * Creates the account, or enriches an existing one.
 *
 * FIRST TOUCH WINS. Attribution fields are only ever written when the stored value is
 * empty — a maker who first arrived through a campaign and later returns directly must
 * keep the original attribution, otherwise every campaign's measured performance decays
 * toward whatever channel the user happened to convert on. The same rule applies to
 * signup_source and country.
 */
export async function upsertAccount(
  email: string,
  context: SignupContext,
  extra: { name?: string | undefined; avatar_url?: string | undefined; verified?: boolean } = {},
): Promise<AccountRecord> {
  const payload = await db();
  const normalised = email.toLowerCase();
  const existing = await findAccount(normalised);

  if (!existing) {
    const created = await payload.create({
      collection: 'accounts',
      data: {
        email: normalised,
        ...(extra.name ? { name: extra.name } : {}),
        ...(extra.avatar_url ? { avatar_url: extra.avatar_url } : {}),
        verified: extra.verified ?? false,
        ...(extra.verified ? { verified_at: new Date().toISOString() } : {}),
        ...(context.signup_source ? { signup_source: context.signup_source } : {}),
        ...(context.country ? { country: context.country } : {}),
        ...(context.utm_source ? { utm_source: context.utm_source } : {}),
        ...(context.utm_medium ? { utm_medium: context.utm_medium } : {}),
        ...(context.utm_campaign ? { utm_campaign: context.utm_campaign } : {}),
      },
    });
    return created as unknown as AccountRecord;
  }

  const patch: Record<string, unknown> = {};

  // Backfill only. `??=` semantics, expressed against stored nulls.
  if (!existing.utm_source && context.utm_source) patch.utm_source = context.utm_source;
  if (!existing.utm_medium && context.utm_medium) patch.utm_medium = context.utm_medium;
  if (!existing.utm_campaign && context.utm_campaign) patch.utm_campaign = context.utm_campaign;
  if (!existing.signup_source && context.signup_source) patch.signup_source = context.signup_source;
  if (!existing.country && context.country) patch.country = context.country;

  if (extra.name && !('name' in existing)) patch.name = extra.name;
  if (extra.verified && !existing.verified) {
    patch.verified = true;
    patch.verified_at = new Date().toISOString();
  }

  if (Object.keys(patch).length === 0) return existing;

  const updated = await payload.update({
    collection: 'accounts',
    id: existing.id,
    data: patch,
  });

  return updated as unknown as AccountRecord;
}

export async function markLogin(email: string): Promise<void> {
  const account = await findAccount(email);
  if (!account) return;

  const payload = await db();
  await payload.update({
    collection: 'accounts',
    id: account.id,
    data: { last_login_at: new Date().toISOString() },
  });
}
