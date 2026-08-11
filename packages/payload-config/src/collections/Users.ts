import type { CollectionConfig } from 'payload';

/** Staff only. Founder signups are the `accounts` collection and never log in here. */
export const Users: CollectionConfig = {
  slug: 'users',
  auth: true,
  admin: {
    useAsTitle: 'email',
    group: 'System',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
    },
  ],
};
