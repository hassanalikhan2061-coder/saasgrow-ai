import { browserRenderEnabled } from '@saasgrow/adapters';

/**
 * THE badge checker. There is exactly one, and both callers use it:
 *
 *   - POST /badge/verify   (interactive, maker clicks "Verify")
 *   - the daily badge cron (unattended, can unpublish a listing)
 *
 * Two copies of this logic is how a listing gets published by one caller and
 * auto-unpublished by the other the next morning. The only permitted difference between
 * the callers is `deep`, which widens the set of pages searched — never the matching
 * rule itself.
 */

const FETCH_TIMEOUT_MS = 10_000;
const MAX_BYTES = 2_000_000;
const USER_AGENT = 'saasgrow.ai badge verifier (+https://saasgrow.ai/badge)';

export type BadgeCheckResult = {
  found: boolean;
  /** How the badge was found. 'rendered' means it was only visible after running JS. */
  mode: 'html' | 'rendered' | null;
  matchedUrl: string | null;
  checked: string[];
};

export type BadgeCheckOptions = {
  /** The maker's site. */
  toolUrl: string;
  slug: string;
  /** Host of this directory, e.g. `saasgrow.ai`. */
  siteHost: string;
  /**
   * Interactive checks also try /about, /credits and /contact. The cron does not: a
   * nightly job that crawls four extra pages per listing is a different load profile,
   * and a maker who moved their badge can always re-verify from the dashboard.
   */
  deep?: boolean;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Boundary-anchored match.
 *
 * The trailing `(?![a-z0-9-])` is the entire point: without it, a badge pointing at
 * `/tools/acme-2` would satisfy a check for `/tools/acme`, so one maker's badge would
 * verify another maker's listing. A trailing `/` or `"` still matches, as it must.
 */
export function buildBadgeMatcher(siteHost: string, slug: string): RegExp {
  return new RegExp(`${escapeRegExp(`${siteHost}/tools/${slug}`)}(?![a-z0-9-])`, 'i');
}

export function htmlContainsBadge(html: string, siteHost: string, slug: string): boolean {
  return buildBadgeMatcher(siteHost, slug).test(html);
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) return null;

    const body = await response.text();
    return body.length > MAX_BYTES ? body.slice(0, MAX_BYTES) : body;
  } catch {
    // Unreachable host, TLS failure, timeout — all just "no badge here".
    return null;
  }
}

/**
 * JS-rendered fallback via Cloudflare Browser Rendering.
 *
 * Inert without credentials, and a render failure returns null rather than throwing —
 * an outage at Cloudflare must never unpublish someone's listing.
 */
async function fetchRenderedHtml(url: string): Promise<string | null> {
  if (!browserRenderEnabled()) return null;

  const accountId = process.env.CF_ACCOUNT_ID;
  const token = process.env.CF_BROWSER_RENDER_TOKEN;

  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/browser-rendering/content`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ url, gotoOptions: { waitUntil: 'networkidle0', timeout: 20_000 } }),
        signal: AbortSignal.timeout(30_000),
      },
    );

    if (!response.ok) return null;

    const payload = (await response.json()) as { success?: boolean; result?: string };
    return payload.success && typeof payload.result === 'string' ? payload.result : null;
  } catch {
    return null;
  }
}

function candidateUrls(toolUrl: string, deep: boolean): string[] {
  const urls: string[] = [];

  try {
    const parsed = new URL(toolUrl);
    urls.push(parsed.toString());

    const root = `${parsed.protocol}//${parsed.host}/`;
    if (root !== parsed.toString()) urls.push(root);

    if (deep) {
      for (const path of ['about', 'credits', 'contact']) {
        urls.push(`${parsed.protocol}//${parsed.host}/${path}`);
      }
    }
  } catch {
    return [];
  }

  return [...new Set(urls)];
}

export async function checkBadge(options: BadgeCheckOptions): Promise<BadgeCheckResult> {
  const { toolUrl, slug, siteHost, deep = false } = options;
  const checked: string[] = [];

  const candidates = candidateUrls(toolUrl, deep);

  // Raw HTML first, and short-circuit on the first hit: a badge present in the source is
  // the outcome we actually want, and there is no reason to pay for a render after that.
  for (const url of candidates) {
    checked.push(url);
    const html = await fetchHtml(url);
    if (html && htmlContainsBadge(html, siteHost, slug)) {
      return { found: true, mode: 'html', matchedUrl: url, checked };
    }
  }

  // Only the maker's own URL is worth the cost of a render.
  const rendered = await fetchRenderedHtml(candidates[0] ?? toolUrl);
  if (rendered && htmlContainsBadge(rendered, siteHost, slug)) {
    // Accept, record, nudge: plain-HTML crawlers will not see this badge, so the listing
    // publishes but the mode is stored so we can tell the maker.
    return { found: true, mode: 'rendered', matchedUrl: candidates[0] ?? toolUrl, checked };
  }

  return { found: false, mode: null, matchedUrl: null, checked };
}
