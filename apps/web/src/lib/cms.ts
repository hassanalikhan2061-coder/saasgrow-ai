import { CMS_URL } from './env';

/**
 * Read-only client for Payload's REST API.
 *
 * Cloudflare Workers have no TCP sockets, so the web app cannot talk to Postgres
 * directly — it reads over HTTP like any other client. That is also why every query here
 * is anonymous: Payload's own access control returns approved tools only, so a mistake
 * in a `where` clause cannot expose a pending or rejected submission.
 */

export type Media = { url?: string | null; alt?: string | null };

export type Category = {
  id: string | number;
  name: string;
  slug: string;
  icon?: string | null;
  description?: string | null;
  tint?: string | null;
  fg?: string | null;
};

export type Tool = {
  id: string | number;
  name: string;
  slug: string;
  url: string;
  tagline?: string | null;
  description?: unknown;
  category?: Category | null;
  pricing?: 'free' | 'freemium' | 'paid' | null;
  logo?: Media | null;
  screenshot?: Media | null;
  logo_bg?: string | null;
  status: string;
  curated?: boolean | null;
  ai_score?: number | null;
  ai_review?: {
    score?: number;
    pros?: string[];
    consideration?: string;
    policy_flag?: boolean;
  } | null;
  link_rel?: 'dofollow' | 'nofollow' | 'sponsored' | null;
  badge_verified?: boolean | null;
  listed_at?: string | null;
  noindex?: boolean | null;
  search_volume?: number | null;
};

type ListResponse<T> = { docs: T[]; totalDocs: number };

async function fetchCms<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${CMS_URL}${path}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    // A CMS blip should degrade a page, never break the whole render.
    return null;
  }
}

export async function listCategories(): Promise<Category[]> {
  const result = await fetchCms<ListResponse<Category>>(
    '/api/categories?limit=100&depth=0&sort=name',
  );
  return result?.docs ?? [];
}

export async function getCategory(slug: string): Promise<Category | null> {
  const result = await fetchCms<ListResponse<Category>>(
    `/api/categories?where[slug][equals]=${encodeURIComponent(slug)}&limit=1&depth=0`,
  );
  return result?.docs[0] ?? null;
}

export type ToolQuery = {
  categorySlug?: string;
  pricing?: string;
  search?: string;
  limit?: number;
  sort?: string;
};

export async function listTools(query: ToolQuery = {}): Promise<Tool[]> {
  const params = new URLSearchParams();
  params.set('limit', String(query.limit ?? 24));
  params.set('depth', '1');
  params.set('sort', query.sort ?? '-listed_at');
  // Redundant with Payload's access control, and deliberately so: defence in depth costs
  // nothing here and makes the intent obvious at the call site.
  params.set('where[status][equals]', 'approved');

  if (query.categorySlug) params.set('where[category.slug][equals]', query.categorySlug);
  if (query.pricing) params.set('where[pricing][equals]', query.pricing);
  if (query.search) params.set('where[name][like]', query.search);

  const result = await fetchCms<ListResponse<Tool>>(`/api/tools?${params.toString()}`);
  return result?.docs ?? [];
}

export async function getTool(slug: string): Promise<Tool | null> {
  const result = await fetchCms<ListResponse<Tool>>(
    `/api/tools?where[slug][equals]=${encodeURIComponent(slug)}&where[status][equals]=approved&limit=1&depth=1`,
  );
  return result?.docs[0] ?? null;
}

export type Post = {
  id: string | number;
  title: string;
  slug: string;
  excerpt?: string | null;
  body?: unknown;
  cover?: Media | null;
  topic?: string | null;
  author?: string | null;
  read_minutes?: number | null;
  published_at?: string | null;
  noindex?: boolean | null;
};

/**
 * Published posts, newest first.
 *
 * The `status` filter is redundant with Payload's access control, which already hides
 * drafts from anonymous readers — kept anyway so the intent is visible at the call site.
 */
export async function listPosts(limit = 3): Promise<Post[]> {
  const params = new URLSearchParams({
    limit: String(limit),
    depth: '1',
    sort: '-published_at',
  });
  params.set('where[status][equals]', 'published');

  const result = await fetchCms<ListResponse<Post>>(`/api/posts?${params.toString()}`);
  return result?.docs ?? [];
}

export async function getPost(slug: string): Promise<Post | null> {
  const result = await fetchCms<ListResponse<Post>>(
    `/api/posts?where[slug][equals]=${encodeURIComponent(slug)}&where[status][equals]=published&limit=1&depth=1`,
  );
  return result?.docs[0] ?? null;
}

export async function countToolsByCategory(): Promise<Map<string, number>> {
  const tools = await listTools({ limit: 500 });
  const counts = new Map<string, number>();

  for (const tool of tools) {
    const slug = tool.category?.slug;
    if (slug) counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }

  return counts;
}

/** Flattens Payload's lexical richText into paragraphs for rendering. */
export function richTextToParagraphs(value: unknown): string[] {
  const root = (value as { root?: { children?: unknown[] } } | null)?.root;
  if (!root?.children) return [];

  return root.children
    .map((node) => {
      const children = (node as { children?: { text?: string }[] }).children ?? [];
      return children.map((child) => child.text ?? '').join('');
    })
    .filter((text) => text.trim().length > 0);
}
