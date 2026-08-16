import type { APIRoute } from 'astro';

import { listCategories, listPosts, listTools } from '../lib/cms';
import { SITE_URL } from '../lib/env';

const escapeXml = (value: string): string =>
  value.replace(/[<>&'"]/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c] ?? c,
  );

export const GET: APIRoute = async () => {
  const [categories, tools, posts] = await Promise.all([
    listCategories(),
    listTools({ limit: 500, sort: '-listed_at' }),
    listPosts(200),
  ]);

  const entries: { loc: string; lastmod?: string }[] = [
    { loc: new URL('/', SITE_URL).toString() },
    { loc: new URL('/tools', SITE_URL).toString() },
    { loc: new URL('/categories', SITE_URL).toString() },
    { loc: new URL('/submit', SITE_URL).toString() },
    { loc: new URL('/about', SITE_URL).toString() },
    { loc: new URL('/contact', SITE_URL).toString() },
  ];

  // The blog index is only worth listing once something is published on it.
  if (posts.length > 0) {
    entries.push({ loc: new URL('/blog', SITE_URL).toString() });
  }

  for (const post of posts) {
    if (post.noindex) continue;
    entries.push({
      loc: new URL(`/blog/${post.slug}`, SITE_URL).toString(),
      ...(post.published_at ? { lastmod: post.published_at.slice(0, 10) } : {}),
    });
  }

  for (const category of categories) {
    entries.push({ loc: new URL(`/categories/${category.slug}`, SITE_URL).toString() });
  }

  for (const tool of tools) {
    // A noindex'd listing is deliberately withheld, so it must not be advertised here.
    if (tool.noindex) continue;
    entries.push({
      loc: new URL(`/tools/${tool.slug}`, SITE_URL).toString(),
      ...(tool.listed_at ? { lastmod: tool.listed_at.slice(0, 10) } : {}),
    });
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map((entry) =>
      [
        '  <url>',
        `    <loc>${escapeXml(entry.loc)}</loc>`,
        ...(entry.lastmod ? [`    <lastmod>${entry.lastmod}</lastmod>`] : []),
        '  </url>',
      ].join('\n'),
    ),
    '</urlset>',
  ].join('\n');

  return new Response(`${xml}\n`, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=3600',
    },
  });
};
