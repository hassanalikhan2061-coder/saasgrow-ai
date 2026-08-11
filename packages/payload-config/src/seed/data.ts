/**
 * Seed data, transcribed from the design handoff catalog
 * (design_handoff_saasgrow_directory/design_files/saas-data.js).
 *
 * Categories are real and ship as-is. The tools are SAMPLE data for local development —
 * fictional products used to exercise listing pages, filters and the badge flow. The
 * seed refuses to run against a non-local database so they cannot reach production.
 */

export type SeedCategory = {
  name: string;
  slug: string;
  icon: string;
  description: string;
  tint: string;
  fg: string;
};

export const seedCategories: SeedCategory[] = [
  { name: 'AI & Machine Learning', slug: 'ai-machine-learning', icon: 'AI', tint: '#e8f6ee', fg: '#0f9d58', description: 'Turn prompts into production-ready workflows.' },
  { name: 'Productivity', slug: 'productivity', icon: 'Pr', tint: '#eef1ff', fg: '#4f46e5', description: 'The calm home for your tasks, notes and time.' },
  { name: 'Marketing', slug: 'marketing', icon: 'Mk', tint: '#fdeef2', fg: '#db2777', description: 'Track every channel from one dashboard.' },
  { name: 'SEO & Growth', slug: 'seo-growth', icon: 'SE', tint: '#fff2e6', fg: '#d97316', description: 'Audit your site and fix issues in minutes.' },
  { name: 'Developer Tools', slug: 'developer-tools', icon: 'De', tint: '#e9f6fb', fg: '#0e93c4', description: 'Deploy previews for every pull request.' },
  { name: 'Design & Creative', slug: 'design-creative', icon: 'Ds', tint: '#f3ecfb', fg: '#7c3aed', description: 'Pick colors and fonts that actually pair.' },
  { name: 'Automation', slug: 'automation', icon: 'Au', tint: '#fef6e0', fg: '#b8860b', description: 'Build workflows without writing code.' },
  { name: 'Analytics', slug: 'analytics', icon: 'An', tint: '#eafaf1', fg: '#059669', description: 'Turn raw events into clear dashboards.' },
  { name: 'Sales & CRM', slug: 'sales-crm', icon: 'CR', tint: '#feeceb', fg: '#dc2626', description: "Close more deals with a pipeline you'll use." },
  { name: 'Customer Support', slug: 'customer-support', icon: 'Su', tint: '#eef4ea', fg: '#4d7c22', description: 'Chat with customers in real time.' },
  { name: 'Finance & Accounting', slug: 'finance-accounting', icon: 'Fi', tint: '#e7f0fe', fg: '#2563eb', description: 'Track every expense without the spreadsheets.' },
  { name: 'HR & Recruiting', slug: 'hr-recruiting', icon: 'HR', tint: '#fdf0e7', fg: '#c2410c', description: "Run reviews people don't dread." },
  { name: 'No-Code & Low-Code', slug: 'no-code-low-code', icon: 'NC', tint: '#e8f6ee', fg: '#0f9d58', description: 'Turn a spreadsheet into a real product.' },
  { name: 'Writing & Content', slug: 'writing-content', icon: 'Wr', tint: '#eef1ff', fg: '#4f46e5', description: 'Generate a month of content in minutes.' },
  { name: 'Email & Newsletters', slug: 'email-newsletters', icon: 'Em', tint: '#fdeef2', fg: '#db2777', description: 'Send emails that actually land in the inbox.' },
  { name: 'Social Media', slug: 'social-media', icon: 'So', tint: '#fff2e6', fg: '#d97316', description: 'Reply to every DM without the burnout.' },
  { name: 'Project Management', slug: 'project-management', icon: 'PM', tint: '#e9f6fb', fg: '#0e93c4', description: 'A wiki your team keeps up to date.' },
  { name: 'Security & Privacy', slug: 'security-privacy', icon: 'Se', tint: '#f3ecfb', fg: '#7c3aed', description: 'Stay compliant without the paperwork.' },
  { name: 'E-commerce', slug: 'e-commerce', icon: 'Ec', tint: '#fef6e0', fg: '#b8860b', description: 'Manage inventory across every channel.' },
  { name: 'Video & Audio', slug: 'video-audio', icon: 'Vi', tint: '#eafaf1', fg: '#059669', description: 'Turn long videos into short-form clips.' },
];

export type SeedTool = {
  name: string;
  slug: string;
  url: string;
  tagline: string;
  description: string;
  categorySlug: string;
  pricing: 'free' | 'freemium' | 'paid';
  logo_bg: string;
  ai_score: number;
  search_volume: number;
};

/**
 * Sample curated listings. Every one is `curated: true`, which means the link-policy
 * hook forces `link_rel: 'nofollow'` regardless of what is written here — seeding them
 * is also how that hook gets proven.
 */
export const seedTools: SeedTool[] = [
  {
    name: 'VertexFlow',
    slug: 'vertexflow',
    url: 'https://example.com/vertexflow',
    tagline: 'Understand any document with one question.',
    description:
      'VertexFlow ingests contracts, reports and spreadsheets, then answers plain-language questions about them with citations back to the source page.',
    categorySlug: 'ai-machine-learning',
    pricing: 'freemium',
    logo_bg: '#fff2e6',
    ai_score: 84,
    search_volume: 2400,
  },
  {
    name: 'BeaconPilot',
    slug: 'beaconpilot',
    url: 'https://example.com/beaconpilot',
    tagline: 'Ship AI features with a single API call.',
    description:
      'BeaconPilot wraps model routing, retries and cost tracking behind one endpoint, so a product team can add an AI feature without standing up its own inference layer.',
    categorySlug: 'ai-machine-learning',
    pricing: 'paid',
    logo_bg: '#fdf0e7',
    ai_score: 79,
    search_volume: 1600,
  },
  {
    name: 'Northgate Analytics',
    slug: 'northgate-analytics',
    url: 'https://example.com/northgate',
    tagline: 'Turn raw events into clear dashboards.',
    description:
      'Northgate collects product events and builds funnel, retention and cohort views without a data team, aimed at founders who need answers before they can justify a warehouse.',
    categorySlug: 'analytics',
    pricing: 'freemium',
    logo_bg: '#eafaf1',
    ai_score: 76,
    search_volume: 3100,
  },
  {
    name: 'Quill & Cadence',
    slug: 'quill-cadence',
    url: 'https://example.com/quill',
    tagline: 'Generate a month of content in minutes.',
    description:
      'A content planner that turns one positioning brief into a scheduled month of posts, keeping tone consistent across channels and flagging where a claim needs a source.',
    categorySlug: 'writing-content',
    pricing: 'paid',
    logo_bg: '#eef1ff',
    ai_score: 71,
    search_volume: 890,
  },
  {
    name: 'Trellis Audit',
    slug: 'trellis-audit',
    url: 'https://example.com/trellis',
    tagline: 'Audit your site and fix issues in minutes.',
    description:
      'Trellis crawls a site, ranks technical SEO problems by how much traffic they actually cost, and writes the fix as a diff you can hand to a developer.',
    categorySlug: 'seo-growth',
    pricing: 'freemium',
    logo_bg: '#fff2e6',
    ai_score: 88,
    search_volume: 5200,
  },
  {
    name: 'Halyard',
    slug: 'halyard',
    url: 'https://example.com/halyard',
    tagline: 'Build workflows without writing code.',
    description:
      'Halyard connects the tools a small team already pays for and runs multi-step automations across them, with a run history that explains exactly why a step did not fire.',
    categorySlug: 'automation',
    pricing: 'free',
    logo_bg: '#fef6e0',
    ai_score: 68,
    search_volume: 1200,
  },
];
