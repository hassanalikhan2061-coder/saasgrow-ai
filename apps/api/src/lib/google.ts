/**
 * Google One Tap credential verification.
 *
 * The credential is a JWT the browser hands us. We verify it server-side against
 * Google's tokeninfo endpoint and then check the claims ourselves — a valid signature
 * only proves Google issued the token, not that it was issued for THIS application.
 */

export type GoogleIdentity = {
  email: string;
  name?: string;
  picture?: string;
};

export async function verifyGoogleCredential(credential: string): Promise<GoogleIdentity | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();

  // No client id configured means the button never rendered; a credential arriving
  // anyway is not something we can validate, so it is rejected.
  if (!clientId || !credential) return null;

  try {
    const response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
      { signal: AbortSignal.timeout(10_000) },
    );

    if (!response.ok) return null;

    const claims = (await response.json()) as {
      aud?: string;
      iss?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      picture?: string;
      exp?: string;
    };

    // aud: issued for us, not for some other site that also uses Google sign-in.
    if (claims.aud !== clientId) return null;

    // iss: actually Google.
    if (claims.iss !== 'accounts.google.com' && claims.iss !== 'https://accounts.google.com') {
      return null;
    }

    // email_verified: Google returns it as the STRING "true" from this endpoint.
    const verified = claims.email_verified === true || claims.email_verified === 'true';
    if (!verified || !claims.email) return null;

    if (claims.exp && Number(claims.exp) * 1000 < Date.now()) return null;

    return {
      email: claims.email.toLowerCase(),
      ...(claims.name ? { name: claims.name } : {}),
      ...(claims.picture ? { picture: claims.picture } : {}),
    };
  } catch {
    return null;
  }
}
