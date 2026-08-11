/**
 * Screenshot capture contract. Implementation lands in phase 2.
 *
 * Capture is best-effort: a failure returns null and the listing falls back to the
 * logo tile. A submission must never fail because a screenshot could not be taken.
 */

export type ScreenshotResult = {
  bytes: Uint8Array;
  contentType: 'image/png' | 'image/jpeg';
};

export type ScreenshotProvider = {
  readonly name: string;
  capture(url: string): Promise<ScreenshotResult | null>;
};
