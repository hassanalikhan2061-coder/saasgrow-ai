import { useEffect, useRef, useState } from 'react';

import { SESSION_EVENT, captureUtm, clearSession, getEmail } from '../../lib/session';

/**
 * Nav account control: "Sign in" when signed out, an avatar dropdown when signed in.
 *
 * Re-reads the session on SESSION_EVENT. Without that, landing on the dashboard straight
 * from a magic link shows "Sign in" to a user who is demonstrably signed in, because
 * this island hydrated before the token was written.
 */
export default function AccountWidget() {
  const [email, setEmail] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const read = () => setEmail(getEmail());
    read();
    captureUtm();

    window.addEventListener(SESSION_EVENT, read);
    // Another tab signing in or out counts too.
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(SESSION_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [open]);

  if (!email) {
    return (
      <a href="/submit" className="sg-signin">
        Sign in
        <style>{`
          .sg-signin { font-size: 14px; font-weight: 500; color: var(--body); text-decoration: none; }
          .sg-signin:hover { color: var(--ink); }
        `}</style>
      </a>
    );
  }

  const initial = email.charAt(0).toUpperCase();

  return (
    /*
     * Astro renders an island inside a display:contents wrapper, so z-index and position
     * set on the wrapper are ignored. The stacking context has to be created INSIDE the
     * island — hence position:relative here rather than on anything Astro emits.
     */
    <div className="sg-acct" ref={rootRef}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="avatar">{initial}</span>
      </button>

      {open && (
        <div className="menu" role="menu">
          <p className="who">{email}</p>
          <a href="/dashboard">Dashboard</a>
          <a href="/submit">Submit a tool</a>
          <button
            type="button"
            onClick={() => {
              clearSession();
              window.location.href = '/';
            }}
          >
            Sign out
          </button>
        </div>
      )}

      <style>{`
        .sg-acct { position: relative; z-index: 50; }
        .sg-acct > button { background: none; border: 0; cursor: pointer; padding: 0; }
        .avatar {
          width: 32px; height: 32px; border-radius: 50%;
          background: var(--accent-tint); color: var(--accent-on-tint);
          display: grid; place-items: center; font-weight: 700; font-size: 14px;
        }
        .menu {
          position: absolute; right: 0; top: 42px; min-width: 210px;
          background: var(--surface); border: 1px solid var(--border-card);
          border-radius: 14px; box-shadow: var(--lift); padding: 8px; display: grid; gap: 2px;
        }
        .menu .who {
          margin: 0; padding: 8px 10px 10px; font-size: 12px; color: var(--faint);
          border-bottom: 1px solid var(--hairline); word-break: break-all;
        }
        .menu a, .menu button {
          text-align: left; background: none; border: 0; cursor: pointer;
          padding: 9px 10px; border-radius: 9px; font-size: 14px;
          color: var(--body); text-decoration: none; font-family: inherit;
        }
        .menu a:hover, .menu button:hover { background: var(--chip-bg-soft); color: var(--ink); }
      `}</style>
    </div>
  );
}
