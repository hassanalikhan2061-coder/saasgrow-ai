/**
 * Screenshot capture via Cloudflare Browser Rendering.
 *
 * Best-effort by design: every failure path returns null rather than throwing, and the
 * provider is inert without credentials. A submission must never fail because a
 * screenshot could not be taken — the listing falls back to the logo tile.
 */

export type ScreenshotResult = {
  bytes: Uint8Array;
  contentType: 'image/png' | 'image/jpeg';
};

export type ScreenshotProvider = {
  readonly name: 'cloudflare' | 'disabled';
  capture(url: string): Promise<ScreenshotResult | null>;
};

const DISABLED_PROVIDER: ScreenshotProvider = {
  name: 'disabled',
  async capture(): Promise<ScreenshotResult | null> {
    return null;
  },
};

export function createScreenshotProvider(
  env: NodeJS.ProcessEnv = process.env,
): ScreenshotProvider {
  const accountId = env.CF_ACCOUNT_ID?.trim();
  const token = env.CF_BROWSER_RENDER_TOKEN?.trim();

  if (!accountId || !token) return DISABLED_PROVIDER;

  return {
    name: 'cloudflare',

    async capture(url: string): Promise<ScreenshotResult | null> {
      try {
        const response = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${accountId}/browser-rendering/screenshot`,
          {
            method: 'POST',
            headers: {
              authorization: `Bearer ${token}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              url,
              screenshotOptions: { type: 'png', fullPage: false },
              viewport: { width: 1280, height: 720 },
              gotoOptions: { waitUntil: 'networkidle0', timeout: 20000 },
            }),
            signal: AbortSignal.timeout(30000),
          },
        );

        if (!response.ok) {
          console.warn(`[screenshot] ${url}: HTTP ${response.status}`);
          return null;
        }

        return {
          bytes: new Uint8Array(await response.arrayBuffer()),
          contentType: 'image/png',
        };
      } catch (error) {
        console.warn(`[screenshot] ${url}: ${(error as Error).message}`);
        return null;
      }
    },
  };
}
