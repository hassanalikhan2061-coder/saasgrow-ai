import type { APIRoute } from 'astro';

import { SITE_URL } from '../lib/env';

/**
 * AI crawler policy.
 *
 * This was an explicit owner decision, matching launched.tools: training and
 * answer-engine crawlers are ALLOWED, because appearing in AI answers is the point of
 * the AEO work. Flip this one constant to reverse it — every rule below is derived from
 * it, so there is no second place to edit and no chance of the two disagreeing.
 */
const ALLOW_AI_CRAWLERS = true;

const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-User',
  'Claude-SearchBot',
  'anthropic-ai',
  'CCBot',
  'Google-Extended',
  'PerplexityBot',
  'Perplexity-User',
  'Applebot-Extended',
  'Bytespider',
  'meta-externalagent',
];

export const GET: APIRoute = () => {
  const lines: string[] = [
    'User-agent: *',
    'Allow: /',
    // Never worth a crawl budget: per-user surfaces and the admin console.
    'Disallow: /dashboard',
    'Disallow: /admin',
    'Disallow: /auth/',
    '',
  ];

  for (const agent of AI_CRAWLERS) {
    lines.push(`User-agent: ${agent}`);
    lines.push(ALLOW_AI_CRAWLERS ? 'Allow: /' : 'Disallow: /');
    lines.push('');
  }

  lines.push(`Sitemap: ${new URL('/sitemap.xml', SITE_URL).toString()}`);
  lines.push(`# Machine-readable summary: ${new URL('/llms.txt', SITE_URL).toString()}`);

  return new Response(`${lines.join('\n')}\n`, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=3600',
    },
  });
};
