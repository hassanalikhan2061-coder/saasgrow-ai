import type { CollectionConfig } from 'payload';

import { isStaff } from '../access/index';

/**
 * Editorial taxonomy. Categories are created by staff only — a submitter picks from
 * this list rather than inventing one, which is what keeps category landing pages
 * worth ranking.
 */
export const Categories: CollectionConfig = {
  slug: 'categories',
  access: {
    read: () => true,
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'description'],
    group: 'Content',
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
      required: true,
      unique: true,
      index: true,
      admin: {
        description: 'URL segment: /categories/<slug>. Changing it breaks existing links.',
      },
    },
    {
      name: 'icon',
      type: 'text',
      admin: {
        description: 'Icon identifier, or the 1-2 character monogram used on the tile.',
      },
    },
    {
      name: 'description',
      type: 'textarea',
      admin: {
        description: 'Shown on the category landing page and used as its meta description.',
      },
    },
    {
      /**
       * Tile colours from the design handoff. Stored rather than derived so an editor
       * can rebalance the palette without a deploy.
       */
      type: 'row',
      fields: [
        {
          name: 'tint',
          type: 'text',
          defaultValue: '#e8f6ee',
          admin: { width: '50%', description: 'Tile background.' },
        },
        {
          name: 'fg',
          type: 'text',
          defaultValue: '#0f9d58',
          admin: { width: '50%', description: 'Tile monogram colour.' },
        },
      ],
    },
  ],
};
