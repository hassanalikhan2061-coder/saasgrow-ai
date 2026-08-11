/**
 * Public build-time configuration.
 *
 * These are inlined into the client bundle by Vite, so they must be read as literal
 * `import.meta.env.PUBLIC_*` property accesses — a dynamic lookup would not be replaced
 * at build time and would arrive as undefined in the browser.
 */

export const SITE_URL = import.meta.env.PUBLIC_SITE_URL || 'http://localhost:4321';
export const API_URL = import.meta.env.PUBLIC_API_URL || 'http://localhost:4000';
export const CMS_URL = import.meta.env.PUBLIC_CMS_URL || 'http://localhost:3000';

/** Empty → the Google one-tap button is not rendered and email OTP is the only path. */
export const GOOGLE_CLIENT_ID = import.meta.env.PUBLIC_GOOGLE_CLIENT_ID || '';

/** Empty → the Turnstile widget is not rendered. */
export const TURNSTILE_SITE_KEY = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || '';

export const SITE_NAME = 'saasgrow.ai';

/** Host string that badge verification searches for in a submitter's HTML. */
export const SITE_HOST = new URL(SITE_URL).host;
