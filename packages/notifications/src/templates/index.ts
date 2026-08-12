/**
 * Transactional email templates.
 *
 * ⚠️ THE SCORE RULE. Not one of these functions accepts a score, a threshold, or a
 * grade, and none may be added. The approval email says "You're live" — never
 * "you scored N/100". This is enforced by the parameter types: there is no field to
 * pass a score through, so a caller cannot leak one by accident. Generic brand copy
 * ("we score every tool out of 100") is fine on the marketing site; a per-tool number
 * in a maker's inbox is not.
 */

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

const INK = '#14140f';
const BODY = '#55554f';
const MUTED = '#8a8a80';
const ACCENT = '#0f9d58';
const CANVAS = '#f6f5f1';
const BORDER = '#e7e5dd';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Shared shell. Inline styles only — email clients discard <style> blocks. */
function layout(heading: string, bodyHtml: string): string {
  return `<!doctype html>
<html><body style="margin:0;padding:32px 16px;background:${CANVAS};font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:${BODY}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border:1px solid ${BORDER};border-radius:18px">
        <tr><td style="padding:32px">
          <p style="margin:0 0 24px;font-size:19px;font-weight:700;color:${INK};letter-spacing:-0.02em">saasgrow<span style="color:${ACCENT}">.ai</span></p>
          <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:700;color:${INK};letter-spacing:-0.02em">${escapeHtml(heading)}</h1>
          ${bodyHtml}
        </td></tr>
      </table>
      <p style="margin:20px 0 0;font-size:12px;color:${MUTED}">saasgrow.ai — a curated directory of SaaS growth tools</p>
    </td></tr>
  </table>
</body></html>`;
}

function paragraph(text: string): string {
  return `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${BODY}">${escapeHtml(text)}</p>`;
}

function button(label: string, href: string): string {
  return `<p style="margin:24px 0"><a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 22px;background:${INK};color:#ffffff;text-decoration:none;border-radius:999px;font-size:14px;font-weight:600">${escapeHtml(label)}</a></p>`;
}

/* ── Auth ─────────────────────────────────────────────────────────────────── */

export function otpEmail(code: string): RenderedEmail {
  return {
    subject: `${code} is your saasgrow.ai sign-in code`,
    html: layout(
      'Your sign-in code',
      [
        paragraph('Enter this code to finish signing in. It expires in 10 minutes.'),
        `<p style="margin:0 0 16px;font-family:'JetBrains Mono',ui-monospace,monospace;font-size:32px;font-weight:600;letter-spacing:0.18em;color:${INK}">${escapeHtml(code)}</p>`,
        paragraph('If you did not request this, you can ignore this email.'),
      ].join('\n'),
    ),
    text: `Your saasgrow.ai sign-in code is ${code}. It expires in 10 minutes.\n\nIf you did not request this, you can ignore this email.`,
  };
}

export function magicLinkEmail(url: string): RenderedEmail {
  return {
    subject: 'Your saasgrow.ai sign-in link',
    html: layout(
      'Sign in to your dashboard',
      [
        paragraph('This link signs you in and stays valid for 7 days.'),
        button('Open my dashboard', url),
        paragraph('If you did not request this, you can ignore this email.'),
      ].join('\n'),
    ),
    text: `Sign in to saasgrow.ai:\n\n${url}\n\nThis link stays valid for 7 days. If you did not request it, you can ignore this email.`,
  };
}

/* ── Listing lifecycle ────────────────────────────────────────────────────── */

/** Approval. Note the parameters: a name and a URL. There is nowhere to put a score. */
export function listingPublishedEmail(toolName: string, toolUrl: string): RenderedEmail {
  return {
    subject: `${toolName} is live on saasgrow.ai`,
    html: layout(
      "You're live",
      [
        paragraph(`${toolName} is now listed and discoverable on saasgrow.ai.`),
        button('View your listing', toolUrl),
        paragraph(
          'Keep the badge on your site to keep your dofollow link active. We check for it daily.',
        ),
      ].join('\n'),
    ),
    text: `${toolName} is live on saasgrow.ai.\n\nView it: ${toolUrl}\n\nKeep the badge on your site to keep your dofollow link active — we check for it daily.`,
  };
}

export function badgeWarningEmail(
  toolName: string,
  toolUrl: string,
  dashboardUrl: string,
): RenderedEmail {
  return {
    subject: `We can't find your saasgrow.ai badge on ${toolName}`,
    html: layout(
      'Your badge is missing',
      [
        paragraph(
          `We check listed sites daily for the saasgrow.ai badge, and we have not been able to find it on ${toolName} for the last two checks.`,
        ),
        paragraph(
          'You have 7 days to restore it. After that the listing is unpublished automatically — you can re-verify at any time to bring it back.',
        ),
        button('Get the embed code', dashboardUrl),
        paragraph(`Listing: ${toolUrl}`),
      ].join('\n'),
    ),
    text: `We can't find the saasgrow.ai badge on ${toolName}.\n\nWe check daily and have missed it twice. You have 7 days to restore it before the listing is unpublished. You can re-verify any time.\n\nGet the embed code: ${dashboardUrl}\nListing: ${toolUrl}`,
  };
}

export function badgeUnpublishedEmail(toolName: string, dashboardUrl: string): RenderedEmail {
  return {
    subject: `${toolName} has been unpublished from saasgrow.ai`,
    html: layout(
      'Listing unpublished',
      [
        paragraph(
          `The grace period has passed and we still could not find the saasgrow.ai badge on ${toolName}, so the listing is no longer public.`,
        ),
        paragraph('Add the badge back and verify to republish it immediately.'),
        button('Restore my listing', dashboardUrl),
      ].join('\n'),
    ),
    text: `${toolName} has been unpublished from saasgrow.ai because we could not find the badge after the grace period.\n\nAdd the badge back and verify to republish immediately: ${dashboardUrl}`,
  };
}
