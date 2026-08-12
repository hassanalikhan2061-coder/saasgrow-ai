import { useEffect, useState } from 'react';

import { API_URL } from '../../lib/env';

/**
 * Staff console.
 *
 * Uses its OWN token, kept under a separate localStorage key from the founder session.
 * Two keys means signing out of one never disturbs the other, and a founder token can
 * never be presented here by accident — the API rejects it regardless, since the two
 * token payload shapes are disjoint.
 */
const ADMIN_TOKEN_KEY = 'sg_admin_token';

type Stats = {
  tools: number;
  approved: number;
  pending: number;
  rejected: number;
  accounts: number;
  submissions_today: number;
  funnel: Record<string, number>;
};

type Submission = {
  slug: string;
  name: string;
  url: string;
  status: string;
  curated: boolean;
  badge_verified: boolean;
  link_rel: string;
  submitted_email: string;
  ai_score: number | null;
  policy_flag: boolean;
  created_at: string;
};

type User = {
  email: string;
  name: string | null;
  verified: boolean;
  country: string | null;
  signup_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  created_at: string;
};

async function adminApi<T>(path: string, token: string): Promise<T | null> {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) return null;
  return (await response.json()) as T;
}

export default function AdminConsole() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [tab, setTab] = useState<'overview' | 'submissions' | 'users'>('overview');

  useEffect(() => {
    setToken(localStorage.getItem(ADMIN_TOKEN_KEY));
  }, []);

  useEffect(() => {
    if (!token) return;
    void (async () => {
      const [s, sub, u] = await Promise.all([
        adminApi<Stats>('/admin/stats', token),
        adminApi<{ submissions: Submission[] }>('/admin/submissions', token),
        adminApi<{ users: User[] }>('/admin/users', token),
      ]);
      if (!s) {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        setToken(null);
        return;
      }
      setStats(s);
      setSubmissions(sub?.submissions ?? []);
      setUsers(u?.users ?? []);
    })();
  }, [token]);

  async function login(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const response = await fetch(`${API_URL}/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = (await response.json().catch(() => null)) as { token?: string } | null;

    if (response.ok && data?.token) {
      localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
      setToken(data.token);
      setPassword('');
    } else {
      setError('Invalid credentials.');
    }
  }

  if (!token) {
    return (
      <form className="ac card" onSubmit={login}>
        <h2>Staff sign-in</h2>
        <label htmlFor="ac-email">Email</label>
        <input id="ac-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label htmlFor="ac-pass">Password</label>
        <input id="ac-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="error">{error}</p>}
        <button className="primary" type="submit">Sign in</button>
        <style>{styles}</style>
      </form>
    );
  }

  return (
    <div className="ac">
      <nav className="tabs">
        {(['overview', 'submissions', 'users'] as const).map((key) => (
          <button key={key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>
            {key}
          </button>
        ))}
        <button
          className="out"
          onClick={() => {
            localStorage.removeItem(ADMIN_TOKEN_KEY);
            setToken(null);
          }}
        >
          Sign out
        </button>
      </nav>

      {tab === 'overview' && stats && (
        <>
          <div className="tiles">
            {[
              ['Tools', stats.tools],
              ['Live', stats.approved],
              ['Pending', stats.pending],
              ['Rejected', stats.rejected],
              ['Accounts', stats.accounts],
              ['Today', stats.submissions_today],
            ].map(([label, value]) => (
              <div key={String(label)} className="tile">
                <p className="k">{label}</p>
                <p className="v">{value}</p>
              </div>
            ))}
          </div>

          <h3>Funnel</h3>
          <div className="tiles">
            {Object.entries(stats.funnel).map(([step, count]) => (
              <div key={step} className="tile">
                <p className="k">{step.replace(/_/g, ' ')}</p>
                <p className="v">{count}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'submissions' && (
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Tool</th><th>Status</th><th>Badge</th><th>rel</th><th>Score</th><th>Flag</th><th>Email</th></tr>
            </thead>
            <tbody>
              {submissions.map((s) => (
                <tr key={s.slug}>
                  <td><a href={`/tools/${s.slug}`}>{s.name}</a>{s.curated && <span className="tag">curated</span>}</td>
                  <td>{s.status}</td>
                  <td>{s.badge_verified ? '✓' : '—'}</td>
                  <td>{s.link_rel}</td>
                  {/* Staff-only surface: the score is legitimate here and nowhere else. */}
                  <td>{s.ai_score ?? '—'}</td>
                  <td>{s.policy_flag ? <span className="flag">policy</span> : '—'}</td>
                  <td className="dim">{s.submitted_email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'users' && (
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Email</th><th>Verified</th><th>Country</th><th>Source</th><th>Campaign</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.email}>
                  <td>{u.email}</td>
                  <td>{u.verified ? '✓' : '—'}</td>
                  <td>{u.country ?? '—'}</td>
                  <td className="dim">{u.signup_source ?? '—'}</td>
                  <td>{u.utm_medium ? <span className="tag">{u.utm_medium}</span> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .ac { display: grid; gap: 20px; }
  .ac.card {
    background: var(--surface); border: 1px solid var(--border-card);
    border-radius: var(--r-card-lg); padding: 30px; max-width: 420px; margin: 0 auto;
  }
  .ac h2 { font-family: var(--font-display); margin: 0 0 16px; color: var(--ink); }
  .ac h3 { font-family: var(--font-display); margin: 8px 0 0; font-size: 18px; color: var(--ink); }
  .ac label { display: block; font-size: 13px; font-weight: 600; margin: 14px 0 6px; color: var(--ink); }
  .ac input {
    width: 100%; box-sizing: border-box; font-family: inherit; font-size: 15px; padding: 11px 14px;
    border: 1px solid var(--border-input); border-radius: var(--r-input);
  }
  .primary {
    margin-top: 20px; width: 100%; background: var(--ink); color: #fff; border: 0;
    border-radius: var(--r-pill); padding: 12px; font-size: 15px; font-weight: 600;
    font-family: inherit; cursor: pointer;
  }
  .error { color: #b3261e; font-size: 14px; margin: 14px 0 0; }
  .tabs { display: flex; gap: 8px; }
  .tabs button {
    text-transform: capitalize; font-family: inherit; font-size: 14px; cursor: pointer;
    background: var(--surface); border: 1px solid var(--border-chip);
    padding: 8px 16px; border-radius: var(--r-pill); color: var(--body);
  }
  .tabs button.on { background: var(--ink); border-color: var(--ink); color: #fff; font-weight: 600; }
  .tabs .out { margin-left: auto; }
  .tiles { display: grid; grid-template-columns: repeat(6, 1fr); gap: 12px; }
  .tile {
    background: var(--surface); border: 1px solid var(--border-card);
    border-radius: var(--r-card); padding: 16px;
  }
  .k { margin: 0 0 6px; font-family: var(--font-mono); font-size: 11px; text-transform: uppercase; color: var(--faint); }
  .v { margin: 0; font-family: var(--font-display); font-size: 26px; font-weight: 700; color: var(--ink); }
  .scroll { overflow-x: auto; background: var(--surface); border: 1px solid var(--border-card); border-radius: var(--r-card); }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th {
    text-align: left; font-family: var(--font-mono); font-size: 11px; text-transform: uppercase;
    color: var(--faint); padding: 14px 16px; border-bottom: 1px solid var(--hairline); white-space: nowrap;
  }
  td { padding: 13px 16px; border-bottom: 1px solid var(--hairline-soft); color: var(--body); }
  td a { color: var(--ink); text-decoration: none; font-weight: 600; }
  td a:hover { color: var(--accent); }
  .dim { color: var(--faint); font-size: 13px; }
  .tag {
    margin-left: 8px; font-family: var(--font-mono); font-size: 10px; text-transform: uppercase;
    background: var(--chip-bg); color: var(--muted); padding: 3px 7px; border-radius: 5px;
  }
  .flag { font-family: var(--font-mono); font-size: 10px; background: #fff2e6; color: #c2410c; padding: 3px 7px; border-radius: 5px; }
  @media (max-width: 900px) { .tiles { grid-template-columns: repeat(2, 1fr); } }
`;
