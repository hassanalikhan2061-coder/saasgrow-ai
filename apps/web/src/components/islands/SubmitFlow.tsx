import { useEffect, useRef, useState } from 'react';

import { GOOGLE_CLIENT_ID, TURNSTILE_SITE_KEY } from '../../lib/env';
import { api, captureUtm, getEmail, setSession, trackFunnel } from '../../lib/session';
import BadgePanel from './BadgePanel';

type Category = { name: string; slug: string };

type Props = {
  categories: Category[];
  /** Cloudflare edge geo, resolved during SSR — an island cannot read request headers. */
  country?: string | undefined;
};

type Step = 'info' | 'plan' | 'badge';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
    };
    google?: any;
  }
}

const STEPS: { key: Step; label: string; hint: string }[] = [
  { key: 'info', label: 'Tool information', hint: 'Tell us what it does' },
  { key: 'plan', label: 'Choose plan', hint: 'Free listing' },
  { key: 'badge', label: 'Get your badge', hint: 'Embed & verify' },
];

export default function SubmitFlow({ categories, country }: Props) {
  const [email, setEmail] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('info');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // sign-in state
  const [signinEmail, setSigninEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const turnstileToken = useRef<string | null>(null);
  const turnstileEl = useRef<HTMLDivElement>(null);
  const googleEl = useRef<HTMLDivElement>(null);

  // submission state
  const [form, setForm] = useState({
    name: '',
    url: '',
    tagline: '',
    description: '',
    category: categories[0]?.slug ?? '',
    pricing: 'free' as 'free' | 'freemium' | 'paid',
  });
  const [ticket, setTicket] = useState<string | null>(null);
  const [slug, setSlug] = useState<string | null>(null);

  useEffect(() => {
    setEmail(getEmail());
    captureUtm();
    void trackFunnel('cta_click');
  }, []);

  // Turnstile renders only when a site key exists. With no key the widget is absent and
  // the API's verification is a no-op pass, so the flow still works end to end locally.
  useEffect(() => {
    if (email || !TURNSTILE_SITE_KEY || !turnstileEl.current) return;

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => {
      if (!turnstileEl.current || !window.turnstile) return;
      window.turnstile.render(turnstileEl.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token: string) => {
          turnstileToken.current = token;
        },
      });
    };
    document.head.appendChild(script);
  }, [email]);

  // Likewise the Google button: no client id, no button, email OTP remains the path.
  useEffect(() => {
    if (email || !GOOGLE_CLIENT_ID || !googleEl.current) return;

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      if (!window.google || !googleEl.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (response: { credential: string }) => {
          const { status, data } = await api<{ token: string; email: string }>('/auth/google', {
            method: 'POST',
            auth: false,
            body: { credential: response.credential, signup_source: 'submit', ...captureUtm() },
          });
          if (status === 200 && data) {
            setSession(data.token, data.email);
            setEmail(data.email);
            void trackFunnel('signup');
          } else {
            setError('Google sign-in failed. Try the email option.');
          }
        },
      });
      window.google.accounts.id.renderButton(googleEl.current, { theme: 'outline', size: 'large', width: 320 });
    };
    document.head.appendChild(script);
  }, [email]);

  async function requestCode() {
    setBusy(true);
    setError(null);
    const { status, data } = await api<{ error?: string }>('/auth/otp/request', {
      method: 'POST',
      auth: false,
      body: {
        email: signinEmail,
        signup_source: 'submit',
        ...(turnstileToken.current ? { turnstile_token: turnstileToken.current } : {}),
        ...captureUtm(),
      },
    });
    setBusy(false);
    if (status === 200) setCodeSent(true);
    else setError(data?.error ?? 'Could not send a code. Try again.');
  }

  async function verifyCode() {
    setBusy(true);
    setError(null);
    const { status, data } = await api<{ token: string; email: string; error?: string }>(
      '/auth/otp/verify',
      { method: 'POST', auth: false, body: { email: signinEmail, code } },
    );
    setBusy(false);
    if (status === 200 && data) {
      setSession(data.token, data.email);
      setEmail(data.email);
      void trackFunnel('signup');
    } else {
      setError(data?.error ?? 'That code is not valid.');
    }
  }

  async function submitInfo(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const { status, data } = await api<{ ticket?: string; message?: string; error?: string }>(
      '/submit/prescreen',
      { method: 'POST', body: form },
    );
    setBusy(false);

    if (status === 200 && data?.ticket) {
      setTicket(data.ticket);
      void trackFunnel('form_complete');
      setStep('plan');
      return;
    }

    // The API returns a neutral message with no score in it; show it verbatim.
    setError(data?.message ?? data?.error ?? 'Something went wrong. Try again.');
  }

  async function finalize() {
    if (!ticket) return;
    setBusy(true);
    setError(null);

    const { status, data } = await api<{ slug?: string; error?: string }>('/submit/finalize', {
      method: 'POST',
      body: { ...form, ticket },
    });
    setBusy(false);

    if (status === 200 && data?.slug) {
      setSlug(data.slug);
      setStep('badge');
      return;
    }
    setError(data?.error ?? 'Could not create the listing.');
  }

  // ── sign-in wall ──────────────────────────────────────────────────────────
  if (!email) {
    return (
      <div className="sf card">
        <h2>First, sign in</h2>
        <p className="sub">
          We need an email address so you can manage your listing and verify your badge.
        </p>

        {GOOGLE_CLIENT_ID && (
          <>
            <div ref={googleEl} className="google" />
            <div className="or"><span>or</span></div>
          </>
        )}

        {!codeSent ? (
          <>
            <label htmlFor="sf-email">Email address</label>
            <input
              id="sf-email"
              type="email"
              value={signinEmail}
              onChange={(e) => setSigninEmail(e.target.value)}
              placeholder="you@company.com"
            />
            {TURNSTILE_SITE_KEY && <div ref={turnstileEl} className="turnstile" />}
            <button className="primary" onClick={requestCode} disabled={busy || !signinEmail}>
              {busy ? 'Sending…' : 'Email me a code'}
            </button>
          </>
        ) : (
          <>
            <label htmlFor="sf-code">6-digit code</label>
            <input
              id="sf-code"
              inputMode="numeric"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
            />
            <button className="primary" onClick={verifyCode} disabled={busy || code.length !== 6}>
              {busy ? 'Checking…' : 'Verify and continue'}
            </button>
            <button className="link" onClick={() => setCodeSent(false)}>Use a different email</button>
          </>
        )}

        {error && <p className="error">{error}</p>}
        <style>{styles}</style>
      </div>
    );
  }

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  return (
    <div className="sf">
      <ol className="stepper">
        {STEPS.map((s, index) => (
          <li key={s.key} className={index === stepIndex ? 'on' : index < stepIndex ? 'done' : ''}>
            <span className="circle">{index < stepIndex ? '✓' : index + 1}</span>
            <span className="labels">
              <strong>{s.label}</strong>
              <em>{s.hint}</em>
            </span>
          </li>
        ))}
      </ol>

      {step === 'info' && (
        <form className="card" onSubmit={submitInfo}>
          <h2>Tool information</h2>

          <label htmlFor="f-name">Tool name</label>
          <input id="f-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />

          <label htmlFor="f-url">Website URL</label>
          <input id="f-url" type="url" required placeholder="https://" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />

          <label htmlFor="f-tagline">Short tagline <span className="count">{form.tagline.length}/100</span></label>
          <input id="f-tagline" required maxLength={100} value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />

          <label htmlFor="f-desc">Description <span className="count">{form.description.length}/320</span></label>
          <textarea id="f-desc" required maxLength={320} rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />

          <div className="row">
            <div>
              <label htmlFor="f-cat">Category</label>
              <select id="f-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Pricing</label>
              <div className="segmented">
                {(['free', 'freemium', 'paid'] as const).map((p) => (
                  <button
                    type="button"
                    key={p}
                    className={form.pricing === p ? 'on' : ''}
                    onClick={() => setForm({ ...form, pricing: p })}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && <p className="error">{error}</p>}

          <button className="primary" type="submit" disabled={busy}>
            {busy ? 'Checking your submission…' : 'Continue →'}
          </button>
          {country && <p className="tiny">Submitting from {country}</p>}
        </form>
      )}

      {step === 'plan' && (
        <div className="card">
          <h2>Choose your plan</h2>
          <div className="plan on">
            <div>
              <h3>Free listing</h3>
              <ul>
                <li>Listed in the directory and category pages</li>
                <li>Dofollow link, earned by verifying your badge</li>
                <li>Included in our AI-readable index</li>
              </ul>
            </div>
            <span className="price">$0</span>
          </div>
          {error && <p className="error">{error}</p>}
          <div className="actions">
            <button className="ghost" onClick={() => setStep('info')}>← Back</button>
            <button className="primary" onClick={finalize} disabled={busy}>
              {busy ? 'Creating…' : 'Continue to get your badge →'}
            </button>
          </div>
        </div>
      )}

      {step === 'badge' && slug && (
        <>
          <BadgePanel
            slug={slug}
            toolUrl={form.url}
            toolName={form.name}
            startExpanded
            onVerified={(liveUrl) => {
              // Published instantly — send them to the live page.
              window.location.href = liveUrl;
            }}
          />
          <p className="later">
            Not ready? <a href="/dashboard">Verify later from your dashboard →</a>
          </p>
        </>
      )}

      <ul className="reassure">
        <li>✓ Free listing</li>
        <li>✓ Dofollow link</li>
        <li>✓ Cited by AI search</li>
        <li>✓ Verified badge</li>
      </ul>

      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .sf { display: block; }
  .card {
    background: var(--surface); border: 1px solid var(--border-card);
    border-radius: var(--r-card-lg); padding: 30px;
  }
  .sf h2 { font-family: var(--font-display); font-size: 22px; margin: 0 0 6px; color: var(--ink); }
  .sub { font-size: 14px; color: var(--muted); margin: 0 0 22px; }
  .sf label {
    display: block; font-size: 13px; font-weight: 600; color: var(--ink);
    margin: 18px 0 7px;
  }
  .count { float: right; font-weight: 400; color: var(--faintest); font-family: var(--font-mono); font-size: 11px; }
  .sf input, .sf textarea, .sf select {
    width: 100%; box-sizing: border-box; font-family: inherit; font-size: 15px;
    padding: 12px 14px; border: 1px solid var(--border-input);
    border-radius: var(--r-input); background: var(--surface); color: var(--ink);
  }
  .sf input:focus, .sf textarea:focus, .sf select:focus {
    outline: none; border-color: var(--accent); box-shadow: var(--glow-accent);
  }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
  .segmented { display: flex; gap: 8px; }
  .segmented button {
    flex: 1; text-transform: capitalize; font-family: inherit; font-size: 14px; cursor: pointer;
    padding: 12px 8px; border-radius: var(--r-input);
    border: 1px solid var(--border-input); background: var(--surface); color: var(--body);
  }
  .segmented button.on { border-color: var(--accent); color: var(--accent-on-tint); background: var(--accent-tint); font-weight: 600; }
  .primary {
    margin-top: 24px; background: var(--ink); color: #fff; border: 0;
    border-radius: var(--r-pill); padding: 13px 26px; font-size: 15px; font-weight: 600;
    font-family: inherit; cursor: pointer;
  }
  .primary:hover { background: var(--accent); }
  .primary:disabled { background: var(--disabled); cursor: default; }
  .ghost {
    margin-top: 24px; background: none; border: 1px solid var(--border-input);
    border-radius: var(--r-pill); padding: 13px 22px; font-size: 15px;
    font-family: inherit; cursor: pointer; color: var(--body);
  }
  .link { display: block; margin: 12px auto 0; background: none; border: 0; color: var(--muted); font-size: 13px; cursor: pointer; font-family: inherit; text-decoration: underline; }
  .actions { display: flex; gap: 12px; justify-content: space-between; }
  .error {
    margin: 18px 0 0; font-size: 14px; color: #b3261e; background: #feeceb;
    border: 1px solid #f7d4d1; padding: 12px 15px; border-radius: var(--r-input);
  }
  .tiny { font-size: 12px; color: var(--faintest); margin: 10px 0 0; }
  .google { display: flex; justify-content: center; margin-bottom: 8px; }
  .turnstile { margin-top: 16px; }
  .or { text-align: center; margin: 18px 0 4px; position: relative; }
  .or::before { content: ''; position: absolute; inset: 50% 0 auto; border-top: 1px solid var(--hairline); }
  .or span { position: relative; background: var(--surface); padding: 0 12px; font-size: 12px; color: var(--faint); }
  .stepper { list-style: none; display: flex; gap: 12px; padding: 0; margin: 0 0 26px; }
  .stepper li { flex: 1; display: flex; align-items: center; gap: 12px; opacity: 0.55; }
  .stepper li.on, .stepper li.done { opacity: 1; }
  .circle {
    width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center;
    background: var(--chip-bg); color: var(--muted); font-weight: 700; flex-shrink: 0;
  }
  .stepper li.on .circle { background: var(--ink); color: #fff; }
  .stepper li.done .circle { background: var(--accent); color: #fff; }
  .labels { display: grid; line-height: 1.3; }
  .labels strong { font-size: 14px; color: var(--ink); }
  .labels em { font-style: normal; font-size: 12px; color: var(--faint); }
  .plan {
    display: flex; justify-content: space-between; gap: 20px; align-items: flex-start;
    border: 1px solid var(--border-input); border-radius: var(--r-card); padding: 22px; margin-top: 18px;
  }
  .plan.on { border-color: var(--accent); background: var(--accent-tint); }
  .plan h3 { margin: 0 0 10px; font-size: 17px; color: var(--ink); }
  .plan ul { margin: 0; padding-left: 18px; display: grid; gap: 6px; font-size: 14px; color: var(--body); }
  .price { font-family: var(--font-display); font-size: 30px; font-weight: 700; color: var(--ink); }
  .later { text-align: center; font-size: 14px; color: var(--muted); margin-top: 18px; }
  .later a { color: var(--accent); }
  .reassure {
    list-style: none; display: flex; flex-wrap: wrap; gap: 18px; justify-content: center;
    padding: 0; margin: 26px 0 0; font-size: 13px; color: var(--muted); font-family: var(--font-mono);
  }
  @media (max-width: 720px) {
    .row { grid-template-columns: 1fr; }
    .stepper { flex-direction: column; gap: 10px; }
  }
`;
