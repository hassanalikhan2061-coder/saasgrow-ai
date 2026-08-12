import { useMemo, useState } from 'react';

import { SITE_URL } from '../../lib/env';
import { api, trackFunnel } from '../../lib/session';

/**
 * Badge embed + verification.
 *
 * ⚠️ ONE component, TWO surfaces: the last step of the submit flow and the maker
 * dashboard both render this. The embed markup and the verify call therefore cannot
 * drift between them — which they would the moment there were two copies, because only
 * one of them would get fixed.
 */

type Variant = 'dark' | 'light' | 'transparent';

const VARIANTS: { key: Variant; label: string }[] = [
  { key: 'dark', label: 'Dark' },
  { key: 'light', label: 'Light' },
  { key: 'transparent', label: 'Transparent' },
];

export type BadgePanelProps = {
  slug: string;
  toolUrl: string;
  toolName: string;
  /** Expanded and highlighted while unverified; collapsed once the listing is live. */
  startExpanded?: boolean;
  verified?: boolean;
  onVerified?: (liveUrl: string) => void;
};

export default function BadgePanel({
  slug,
  toolUrl,
  toolName,
  startExpanded = true,
  verified = false,
  onVerified,
}: BadgePanelProps) {
  const [variant, setVariant] = useState<Variant>('dark');
  const [open, setOpen] = useState(startExpanded);
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const listingUrl = `${SITE_URL}/tools/${slug}`;

  const embed = useMemo(
    () =>
      `<a href="${listingUrl}" target="_blank" rel="noopener">\n  <img src="${SITE_URL}/badge/${variant}.svg" alt="${toolName} is featured on saasgrow.ai" width="200" height="54" />\n</a>`,
    [listingUrl, variant, toolName],
  );

  async function copy() {
    await navigator.clipboard.writeText(embed);
    setCopied(true);
    void trackFunnel('badge_copy');
    setTimeout(() => setCopied(false), 2000);
  }

  async function verify() {
    setChecking(true);
    setError(null);
    setSuccess(null);
    void trackFunnel('badge_verify');

    const { status, data } = await api<{ url?: string; message?: string }>('/badge/verify', {
      method: 'POST',
      body: { slug },
    });

    setChecking(false);

    if (status === 200 && data?.url) {
      setSuccess('Badge verified — your listing is live.');
      onVerified?.(data.url);
      return;
    }

    setError(
      data?.message ??
        "We couldn't find the badge. Make sure it appears in your page's HTML source, then try again.",
    );
  }

  if (!open) {
    return (
      <div className="bp collapsed">
        <button type="button" className="ghost" onClick={() => setOpen(true)}>
          Get embed code
        </button>
        <style>{styles}</style>
      </div>
    );
  }

  return (
    <div className={verified ? 'bp' : 'bp highlight'}>
      <header>
        <h3>{verified ? 'Your badge' : 'Add your badge to publish'}</h3>
        {verified && (
          <button type="button" className="ghost small" onClick={() => setOpen(false)}>
            Hide
          </button>
        )}
      </header>

      {/* Stated up front, before the code — the single most common reason verification fails. */}
      <p className="lead">
        The badge must appear in your page's <strong>HTML source</strong>. If your site is
        built with React or Next.js, render it from a server component — a badge injected
        by JavaScript after load is invisible to plain-HTML crawlers.
      </p>

      <div className="variants" role="group" aria-label="Badge style">
        {VARIANTS.map((v) => (
          <button
            key={v.key}
            type="button"
            className={variant === v.key ? 'chip on' : 'chip'}
            onClick={() => setVariant(v.key)}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div className={`preview ${variant}`}>
        <img src={`${SITE_URL}/badge/${variant}.svg`} alt="Badge preview" width={200} height={54} />
      </div>

      <pre className="code">{embed}</pre>

      <button type="button" className="primary" onClick={copy}>
        {copied ? 'Copied ✓' : 'Copy embed code'}
      </button>

      <hr />

      <label className="verify-label" htmlFor={`verify-${slug}`}>
        Verify badge by URL
      </label>
      <div className="verify">
        {/* Prefilled with the submitted URL — the maker should not have to retype it. */}
        <input id={`verify-${slug}`} defaultValue={toolUrl} readOnly />
        <button type="button" className="primary" onClick={verify} disabled={checking}>
          {checking ? 'Checking…' : 'Verify badge'}
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      {success && <p className="ok">{success}</p>}

      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .bp {
    background: var(--surface);
    border: 1px solid var(--border-card);
    border-radius: var(--r-card);
    padding: 24px;
  }
  .bp.highlight { border-color: var(--accent); box-shadow: var(--glow-accent); }
  .bp.collapsed { padding: 14px; border-style: dashed; }
  .bp header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .bp h3 { margin: 0 0 4px; font-size: 18px; font-family: var(--font-display); color: var(--ink); }
  .lead { font-size: 14px; color: var(--muted); line-height: 1.6; margin: 10px 0 18px; }
  .lead strong { color: var(--ink); }
  .variants { display: flex; gap: 8px; margin-bottom: 16px; }
  .chip {
    font-family: inherit; font-size: 13px; cursor: pointer;
    background: var(--surface); border: 1px solid var(--border-chip);
    padding: 7px 14px; border-radius: var(--r-pill); color: var(--body);
  }
  .chip.on { background: var(--ink); border-color: var(--ink); color: #fff; font-weight: 600; }
  .preview {
    display: grid; place-items: center; padding: 22px;
    border-radius: var(--r-input); margin-bottom: 16px;
  }
  .preview.dark { background: var(--chip-bg-soft); }
  .preview.light { background: var(--chip-bg); }
  .preview.transparent {
    background:
      linear-gradient(45deg, #eceae3 25%, transparent 25%),
      linear-gradient(-45deg, #eceae3 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #eceae3 75%),
      linear-gradient(-45deg, transparent 75%, #eceae3 75%);
    background-size: 16px 16px;
    background-position: 0 0, 0 8px, 8px -8px, -8px 0;
  }
  .code {
    background: var(--dark); color: #e8e8e0; border-radius: var(--r-input);
    padding: 16px; font-family: var(--font-mono); font-size: 12px; line-height: 1.6;
    overflow-x: auto; margin: 0 0 14px; white-space: pre;
  }
  .primary {
    background: var(--ink); color: #fff; border: 0; border-radius: var(--r-pill);
    padding: 11px 22px; font-size: 14px; font-weight: 600; font-family: inherit; cursor: pointer;
  }
  .primary:hover { background: var(--accent); }
  .primary:disabled { background: var(--disabled); cursor: default; }
  .ghost {
    background: none; border: 1px solid var(--border-input); border-radius: var(--r-pill);
    padding: 9px 18px; font-size: 14px; font-family: inherit; cursor: pointer; color: var(--body);
  }
  .ghost:hover { border-color: var(--accent); color: var(--accent); }
  .ghost.small { padding: 6px 12px; font-size: 13px; }
  hr { border: 0; border-top: 1px solid var(--hairline); margin: 22px 0 18px; }
  .verify-label { display: block; font-size: 13px; font-weight: 600; color: var(--ink); margin-bottom: 8px; }
  .verify { display: flex; gap: 10px; }
  .verify input {
    flex: 1; min-width: 0; font-family: inherit; font-size: 14px; padding: 11px 14px;
    border: 1px solid var(--border-input); border-radius: var(--r-input);
    background: var(--chip-bg-softest); color: var(--muted);
  }
  .error {
    margin: 14px 0 0; font-size: 14px; color: #b3261e;
    background: #feeceb; border: 1px solid #f7d4d1; padding: 11px 14px; border-radius: var(--r-input);
  }
  .ok {
    margin: 14px 0 0; font-size: 14px; color: var(--success-text);
    background: var(--success-bg); border: 1px solid var(--success-border);
    padding: 11px 14px; border-radius: var(--r-input);
  }
`;
