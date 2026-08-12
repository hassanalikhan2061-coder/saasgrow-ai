import { useEffect, useState } from 'react';

import { SITE_URL } from '../../lib/env';
import { api, getEmail, getToken } from '../../lib/session';
import BadgePanel from './BadgePanel';

type Timeline = { type: string; message: string | null; at: string };

type MakerTool = {
  slug: string;
  name: string;
  url: string;
  tagline: string | null;
  status: string;
  badge_verified: boolean;
  badge_render_mode: string | null;
  listed_at: string | null;
  created_at: string;
  timeline: Timeline[];
};

const STATUS_LABEL: Record<string, string> = {
  pending: 'Awaiting badge',
  approved: 'Live',
  rejected: 'Not listed',
  needs_changes: 'Unpublished',
};

export default function Dashboard() {
  const [tools, setTools] = useState<MakerTool[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { status, data } = await api<{ tools: MakerTool[] }>('/me/tools');
    if (status === 401) {
      window.location.href = '/submit';
      return;
    }
    if (status !== 200 || !data) {
      setError('Could not load your submissions.');
      return;
    }
    setTools(data.tools);
  }

  useEffect(() => {
    if (!getToken()) {
      window.location.href = '/submit';
      return;
    }
    void load();
  }, []);

  if (error) return <p className="dash-error">{error}</p>;
  if (!tools) return <p className="dash-loading">Loading your submissions…</p>;

  if (tools.length === 0) {
    return (
      <div className="dash-empty">
        <h2>Nothing submitted yet</h2>
        <p>Add your first tool and it can be live in a couple of minutes.</p>
        <a className="dash-cta" href="/submit">Submit a tool</a>
        <style>{styles}</style>
      </div>
    );
  }

  return (
    <div className="dash">
      <p className="who">Signed in as {getEmail()}</p>

      {tools.map((tool) => {
        const live = tool.status === 'approved';
        const needsBadge = !tool.badge_verified;

        return (
          <article key={tool.slug} className="item">
            <header>
              <div>
                <h2>
                  {live ? (
                    <a href={`${SITE_URL}/tools/${tool.slug}`}>{tool.name}</a>
                  ) : (
                    tool.name
                  )}
                </h2>
                <p className="tagline">{tool.tagline}</p>
              </div>
              <span className={`status ${tool.status}`}>{STATUS_LABEL[tool.status] ?? tool.status}</span>
            </header>

            {tool.badge_render_mode === 'rendered' && (
              // Accepted and published, but worth telling them: plain-HTML crawlers
              // cannot see a JS-injected badge.
              <p className="nudge">
                Your badge was only visible after JavaScript ran. It counts, but crawlers
                that read plain HTML will not see it — rendering it server-side is safer.
              </p>
            )}

            {/*
              The same BadgePanel the submit flow uses. Expanded and highlighted while a
              listing still needs its badge; collapsed to "Get embed code" once live —
              which is how "verify later from your dashboard" is honoured.
            */}
            <BadgePanel
              slug={tool.slug}
              toolUrl={tool.url}
              toolName={tool.name}
              startExpanded={needsBadge}
              verified={tool.badge_verified}
              onVerified={() => void load()}
            />

            {tool.timeline.length > 0 && (
              <ol className="timeline">
                {tool.timeline.map((entry, index) => (
                  <li key={index}>
                    <span className="dot" />
                    <div>
                      {/* Submitter-visible message only — never the admin-only data. */}
                      <p>{entry.message ?? entry.type.replace(/_/g, ' ')}</p>
                      <time>{new Date(entry.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</time>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </article>
        );
      })}

      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .dash { display: grid; gap: 26px; }
  .who { font-size: 13px; color: var(--faint); margin: 0; }
  .dash-loading, .dash-error { color: var(--muted); font-size: 15px; }
  .dash-empty {
    background: var(--surface); border: 1px solid var(--border-card);
    border-radius: var(--r-card-lg); padding: 46px; text-align: center;
  }
  .dash-empty h2 { font-family: var(--font-display); margin: 0 0 8px; color: var(--ink); }
  .dash-empty p { color: var(--muted); margin: 0 0 22px; }
  .dash-cta {
    display: inline-block; background: var(--ink); color: #fff; text-decoration: none;
    padding: 12px 24px; border-radius: var(--r-pill); font-weight: 600; font-size: 14px;
  }
  .item {
    background: var(--canvas); border: 1px solid var(--border-card);
    border-radius: var(--r-card-lg); padding: 24px; display: grid; gap: 18px;
  }
  .item > header { display: flex; justify-content: space-between; gap: 18px; align-items: flex-start; }
  .item h2 { font-family: var(--font-display); font-size: 20px; margin: 0 0 4px; color: var(--ink); }
  .item h2 a { color: inherit; text-decoration: none; }
  .item h2 a:hover { color: var(--accent); }
  .tagline { margin: 0; font-size: 14px; color: var(--muted); }
  .status {
    font-family: var(--font-mono); font-size: 11px; font-weight: 600; white-space: nowrap;
    padding: 6px 11px; border-radius: var(--r-chip);
    background: var(--chip-bg); color: var(--muted);
  }
  .status.approved { background: var(--accent-tint); color: var(--accent-on-tint); }
  .status.needs_changes, .status.rejected { background: #feeceb; color: #b3261e; }
  .nudge {
    margin: 0; font-size: 13px; color: var(--muted); background: var(--chip-bg-softest);
    border-left: 3px solid var(--border-chip); padding: 11px 14px; border-radius: 0 8px 8px 0;
  }
  .timeline { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
  .timeline li { display: flex; gap: 12px; align-items: flex-start; }
  .dot {
    width: 8px; height: 8px; border-radius: 50%; background: var(--accent);
    margin-top: 6px; flex-shrink: 0;
  }
  .timeline p { margin: 0; font-size: 14px; color: var(--body); }
  .timeline time { font-size: 12px; color: var(--faintest); }
`;
