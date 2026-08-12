import type { APIRoute } from 'astro';

/**
 * The badge image itself, in three variants.
 *
 * Served as SVG so it stays crisp and weighs almost nothing on a maker's site. The
 * variant is in the filename rather than a query string because some CDNs and static
 * hosts strip query strings when proxying images.
 */

type Variant = { bg: string; fg: string; sub: string; border: string };

const VARIANTS: Record<string, Variant> = {
  dark: { bg: '#14140f', fg: '#ffffff', sub: '#a8a89f', border: 'none' },
  light: { bg: '#ffffff', fg: '#14140f', sub: '#6a6a60', border: '#e7e5dd' },
  transparent: { bg: 'none', fg: '#14140f', sub: '#6a6a60', border: '#e7e5dd' },
};

export const GET: APIRoute = ({ params }) => {
  const variant = VARIANTS[params.variant ?? 'dark'] ?? VARIANTS.dark!;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="54" viewBox="0 0 200 54" role="img" aria-label="Featured on saasgrow.ai">
  <rect x="0.5" y="0.5" width="199" height="53" rx="10"
        fill="${variant.bg === 'none' ? 'none' : variant.bg}"
        stroke="${variant.border === 'none' ? 'none' : variant.border}"/>
  <rect x="14" y="16" width="22" height="22" rx="6" fill="#0f9d58"/>
  <rect x="22" y="24" width="6" height="6" rx="1" fill="#ffffff" transform="rotate(45 25 27)"/>
  <text x="46" y="24" font-family="'JetBrains Mono',ui-monospace,monospace" font-size="9"
        letter-spacing="1.1" fill="${variant.sub}">FEATURED ON</text>
  <text x="46" y="40" font-family="'Space Grotesk',system-ui,sans-serif" font-size="16"
        font-weight="700" letter-spacing="-0.4" fill="${variant.fg}">saasgrow<tspan fill="#0f9d58">.ai</tspan></text>
</svg>`;

  return new Response(svg, {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': 'public, max-age=3600, s-maxage=86400',
      // Embedded cross-origin by design.
      'access-control-allow-origin': '*',
    },
  });
};
