import type { APIRoute } from 'astro';

import { listCategories, listTools } from '../lib/cms';
import { SITE_URL } from '../lib/env';

/**
 * /llms.txt — a machine-readable summary of the directory, generated from the CMS on
 * every request rather than hand-maintained, so it cannot drift from what is listed.
 *
 * ⚠️ No scores appear here. This file is public, so emitting a per-tool score would leak
 * one for every user submission in the directory at once.
 */
export const GET: APIRoute = async () => {
  const [categories, tools] = await Promise.all([
    listCategories(),
    listTools({ limit: 200, sort: '-listed_at' }),
  ]);

  const byCategory = new Map<string, typeof tools>();
  for (const tool of tools) {
    const slug = tool.category?.slug ?? 'uncategorised';
    byCategory.set(slug, [...(byCategory.get(slug) ?? []), tool]);
  }

  const lines: string[] = [
    '# saasgrow.ai',
    '',
    '> A curated directory of SaaS growth tools. Every listing is screened before it goes live:',
    '> editorial picks are researched and reviewed, and maker submissions are screened on',
    '> submission and published once the maker verifies our badge on their own site.',
    '',
    `Tools listed: ${tools.length}`,
    `Categories: ${categories.length}`,
    '',
    '## Browse',
    '',
    `- [All tools](${new URL('/tools', SITE_URL)})`,
    `- [Categories](${new URL('/categories', SITE_URL)})`,
    `- [Submit a tool](${new URL('/submit', SITE_URL)})`,
    '',
  ];

  for (const category of categories) {
    const items = byCategory.get(category.slug) ?? [];
    if (items.length === 0) continue;

    lines.push(`## ${category.name}`);
    if (category.description) lines.push('', category.description);
    lines.push('');

    for (const tool of items) {
      const url = new URL(`/tools/${tool.slug}`, SITE_URL).toString();
      lines.push(`- [${tool.name}](${url}): ${tool.tagline ?? ''}`.trimEnd());
    }
    lines.push('');
  }

  return new Response(`${lines.join('\n')}\n`, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=3600',
    },
  });
};
