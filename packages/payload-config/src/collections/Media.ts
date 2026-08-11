import type { CollectionConfig } from 'payload';

import { isStaff } from '../access/index';

/**
 * Upload collection. Targets R2 when the storage plugin is enabled; otherwise files
 * land on local disk under apps/cms/media so uploads work with zero credentials.
 */
export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    read: () => true,
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  admin: {
    group: 'Content',
  },
  upload: {
    staticDir: 'media',
    mimeTypes: ['image/*'],
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
    },
    {
      name: 'kind',
      type: 'select',
      defaultValue: 'other',
      options: [
        { label: 'Logo', value: 'logo' },
        { label: 'Screenshot', value: 'screenshot' },
        { label: 'Open Graph', value: 'og' },
        { label: 'Other', value: 'other' },
      ],
    },
  ],
};
