import type { CollectionConfig } from 'payload';

import { isStaff, isStaffOrApproved } from '../access/index';
import { enforceLinkPolicy } from './hooks/linkPolicy';
import { ensureToolSlug } from './hooks/slug';

/**
 * Directory listings — both editorial imports (`curated: true`) and maker submissions.
 *
 * The two differ in more than provenance: curated tools show a full review and score
 * breakdown, user submissions show the maker's own copy plus AI pros and a single
 * consideration, and only user submissions can ever earn a dofollow link.
 */
export const Tools: CollectionConfig = {
  slug: 'tools',
  access: {
    read: isStaffOrApproved,
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'status', 'curated', 'badge_verified', 'link_rel', 'listed_at'],
    group: 'Content',
  },
  hooks: {
    beforeValidate: [ensureToolSlug],
    beforeChange: [enforceLinkPolicy],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        description:
          'Left blank, this is generated from the name and de-duplicated (acme → acme-2). ' +
          'Typed explicitly, a collision is an error rather than a silent rename.',
      },
    },
    {
      name: 'url',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'tagline',
      type: 'text',
      maxLength: 100,
    },
    {
      name: 'description',
      type: 'richText',
    },
    {
      name: 'category',
      type: 'relationship',
      relationTo: 'categories',
      index: true,
    },
    {
      name: 'pricing',
      type: 'select',
      defaultValue: 'free',
      options: [
        { label: 'Free', value: 'free' },
        { label: 'Freemium', value: 'freemium' },
        { label: 'Paid', value: 'paid' },
      ],
    },
    {
      name: 'logo',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'screenshot',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'logo_bg',
      type: 'text',
      admin: { description: 'Swatch behind the logo tile, e.g. #e8f6ee.' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Approved', value: 'approved' },
        { label: 'Rejected', value: 'rejected' },
        { label: 'Needs changes', value: 'needs_changes' },
      ],
      admin: {
        description:
          'A rejected submission still occupies a row — daily quotas count rows, so the ' +
          'attempt is burned by the rejection itself.',
      },
    },
    {
      name: 'tier',
      type: 'select',
      defaultValue: 'free',
      options: [{ label: 'Free', value: 'free' }],
      admin: { description: 'Only one tier exists today; the field is kept for paid tiers.' },
    },
    {
      name: 'curated',
      type: 'checkbox',
      defaultValue: false,
      index: true,
      admin: { description: 'Editorial import rather than a maker submission.' },
    },
    {
      name: 'ai_score',
      type: 'number',
      admin: {
        description:
          'NEVER render this to a free submitter — not on their page, not in the ' +
          'dashboard, not in any email. Score and breakdown are curated-only.',
      },
    },
    {
      name: 'ai_review',
      type: 'json',
      admin: { description: 'The review object from the median scoring run.' },
    },
    {
      name: 'submitted_email',
      type: 'email',
      index: true,
    },
    {
      name: 'listed_at',
      type: 'date',
      index: true,
    },
    {
      name: 'link_rel',
      type: 'select',
      defaultValue: 'nofollow',
      options: [
        { label: 'Dofollow (earned)', value: 'dofollow' },
        { label: 'Nofollow', value: 'nofollow' },
        { label: 'Sponsored', value: 'sponsored' },
      ],
      admin: {
        description:
          'Maintained by the link-policy hook. Curated imports stay nofollow; a maker ' +
          'earns dofollow by verifying their badge. Set sponsored by hand for ad placements.',
      },
    },
    {
      type: 'collapsible',
      label: 'Badge',
      fields: [
        {
          name: 'badge_verified',
          type: 'checkbox',
          defaultValue: false,
          index: true,
        },
        {
          name: 'badge_render_mode',
          type: 'select',
          options: [
            { label: 'HTML source', value: 'html' },
            { label: 'JS-rendered', value: 'rendered' },
          ],
          admin: {
            description:
              'A JS-rendered badge still publishes — it is recorded, not punished, ' +
              'because plain-HTML crawlers will not see it.',
          },
        },
        { name: 'badge_last_seen', type: 'date' },
        {
          name: 'badge_missing_streak',
          type: 'number',
          defaultValue: 0,
          admin: { description: 'Consecutive daily checks with no badge found. 2 triggers a warning.' },
        },
        { name: 'badge_warned_at', type: 'date' },
      ],
    },
    {
      type: 'collapsible',
      label: 'Link health',
      fields: [
        { name: 'url_last_checked_at', type: 'date' },
        { name: 'url_last_status', type: 'number', admin: { description: 'Last HTTP status.' } },
        { name: 'url_failing_streak', type: 'number', defaultValue: 0 },
      ],
    },
    {
      type: 'collapsible',
      label: 'Indexing',
      fields: [
        {
          name: 'noindex',
          type: 'checkbox',
          defaultValue: false,
          index: true,
          admin: {
            description:
              'Held back from search engines. The weekly index-drip cron clears this in ' +
              'batches, highest search_volume first.',
          },
        },
        {
          name: 'search_volume',
          type: 'number',
          index: true,
          admin: { description: 'Estimated monthly searches. Orders the index drip.' },
        },
      ],
    },
  ],
};
