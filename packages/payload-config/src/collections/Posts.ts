import type { CollectionConfig } from 'payload';

import { isStaff } from '../access/index';
import { ensurePostSlug } from './hooks/slug';

/**
 * Editorial posts.
 *
 * Staff-authored only — there is no maker-facing submission path here, and deliberately
 * so: the directory's screening rules govern tool listings, and a public write path into
 * editorial content would sit entirely outside them.
 *
 * Anonymous readers see published posts only, enforced by access control rather than by
 * remembering to filter at every call site.
 */
export const Posts: CollectionConfig = {
  slug: 'posts',
  access: {
    read: ({ req }) => {
      if (req.user) return true;
      return { status: { equals: 'published' } };
    },
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'topic', 'published_at'],
    group: 'Content',
  },
  hooks: {
    beforeValidate: [ensurePostSlug],
  },
  fields: [
    {
      name: 'title',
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
          'Left blank, generated from the title and de-duplicated. Typed explicitly, a ' +
          'collision is an error rather than a silent rename.',
      },
    },
    {
      name: 'excerpt',
      type: 'textarea',
      maxLength: 320,
      admin: { description: 'Shown on cards and used as the meta description.' },
    },
    {
      name: 'body',
      type: 'richText',
    },
    {
      name: 'cover',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'topic',
      type: 'text',
      index: true,
      admin: { description: 'Free-text topic chip, e.g. “Growth” or “SEO”.' },
    },
    {
      name: 'author',
      type: 'text',
    },
    {
      name: 'read_minutes',
      type: 'number',
      admin: { description: 'Estimated reading time in minutes.' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
    },
    {
      name: 'published_at',
      type: 'date',
      index: true,
      admin: { description: 'Drives ordering. Set this when you publish.' },
    },
    {
      name: 'noindex',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Keep this post out of search engines.' },
    },
  ],
};
