import { useEffect, useState } from 'react';

import { setSession } from '../../lib/session';

/**
 * Consumes a magic-link token.
 *
 * The token arrives in the URL FRAGMENT (`#token=…`), not the query string, so it is
 * never sent to a server, never lands in an access log, and never leaks through a
 * Referer header.
 *
 * Nothing here mutates server state. Email and link scanners — Gmail, Outlook SafeLinks —
 * fetch every URL they see, so a link that consumed a token or published something on
 * GET would fire the moment the email was delivered. This page only stores a token the
 * recipient's browser already received.
 */
export default function MagicLink() {
  const [status, setStatus] = useState<'working' | 'bad'>('working');

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = hash.get('token');

    if (!token || !token.includes('.')) {
      setStatus('bad');
      return;
    }

    // Read the email out of the token's payload so the nav can greet them immediately.
    // The signature is verified server-side on the next API call; this is display only.
    let email = '';
    try {
      const body = token.split('.')[0] ?? '';
      const decoded = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/'))) as {
        email?: string;
      };
      email = decoded.email ?? '';
    } catch {
      setStatus('bad');
      return;
    }

    if (!email) {
      setStatus('bad');
      return;
    }

    // setSession dispatches the session event, so the nav widget re-checks rather than
    // staying on "Sign in" for a user who is now signed in.
    setSession(token, email);
    history.replaceState(null, '', '/auth/magic');
    window.location.href = '/dashboard';
  }, []);

  if (status === 'bad') {
    return (
      <div className="ml">
        <h1>That link didn't work</h1>
        <p>It may have expired, or been altered in transit. Request a fresh one and try again.</p>
        <a href="/submit">Get a new link →</a>
        <style>{styles}</style>
      </div>
    );
  }

  return (
    <div className="ml">
      <h1>Signing you in…</h1>
      <p>One moment.</p>
      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .ml { text-align: center; padding: 80px 20px; }
  .ml h1 { font-family: var(--font-display); font-size: 28px; color: var(--ink); margin: 0 0 10px; }
  .ml p { color: var(--muted); margin: 0 0 20px; }
  .ml a { color: var(--accent); font-weight: 600; text-decoration: none; }
`;
