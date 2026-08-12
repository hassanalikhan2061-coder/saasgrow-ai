import type { Tool } from './cms';
import { SITE_NAME, SITE_URL } from './env';

/**
 * Structured data.
 *
 * The sitewide graph is emitted once per page from the base layout. Page-specific
 * entities (BreadcrumbList, SoftwareApplication, FAQPage) are emitted by the pages that
 * own them, so no page carries structured data describing content it does not show.
 */

export function organizationGraph(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: SITE_NAME,
        url: SITE_URL,
        description: 'A curated directory of SaaS growth tools.',
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_NAME,
        publisher: { '@id': `${SITE_URL}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${SITE_URL}/tools?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function breadcrumbs(trail: { name: string; path: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: new URL(crumb.path, SITE_URL).toString(),
    })),
  };
}

/**
 * SoftwareApplication for a tool page.
 *
 * ⚠️ No aggregateRating, and no rating derived from ai_score. A score is never shown to
 * a free submitter, and emitting one as structured data would publish it to the whole
 * web — a louder version of the same leak.
 */
export function softwareApplication(tool: Tool): Record<string, unknown> {
  const priceLabel: Record<string, string> = {
    free: '0',
    freemium: '0',
    paid: '',
  };

  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: tool.name,
    url: tool.url,
    applicationCategory: 'BusinessApplication',
    ...(tool.tagline ? { description: tool.tagline } : {}),
    ...(tool.category ? { applicationSubCategory: tool.category.name } : {}),
    offers: {
      '@type': 'Offer',
      ...(priceLabel[tool.pricing ?? 'paid'] !== ''
        ? { price: priceLabel[tool.pricing ?? 'free'], priceCurrency: 'USD' }
        : {}),
      availability: 'https://schema.org/InStock',
    },
  };
}

/** rel attribute for an outbound link to a listed tool. */
export function outboundRel(tool: Tool): string {
  const base = 'noopener';
  switch (tool.link_rel) {
    case 'dofollow':
      return base;
    case 'sponsored':
      return `${base} sponsored`;
    default:
      return `${base} nofollow`;
  }
}
