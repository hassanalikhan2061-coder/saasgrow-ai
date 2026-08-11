import type { CollectionConfig } from 'payload';

import { isStaff } from '../access/index';

/**
 * Funnel instrumentation: one row per visitor per step, at most.
 *
 * ⚠️ The dedupe guarantee is a COMPOUND UNIQUE INDEX on (visitor_id, step), created in
 * the migration — Payload's collection config has no field-level way to express it, so
 * it does not exist in a dev schema push and must not be removed from the SQL.
 *
 * Client-side localStorage suppression is only an optimisation to save a round trip. It
 * is not the guarantee: a cleared cache, a second device, or a hand-crafted request all
 * bypass it, and the funnel numbers still have to be right. Inserts rely on the index
 * raising a conflict, never on a stored counter.
 *
 * `email` starts null for anonymous rows and is backfilled at signup, so the funnel can
 * be read either anonymously or attributed.
 */
export const FunnelEvents: CollectionConfig = {
  slug: 'funnel_events',
  access: {
    read: isStaff,
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  admin: {
    useAsTitle: 'step',
    defaultColumns: ['step', 'visitor_id', 'email', 'createdAt'],
    group: 'Submissions',
  },
  fields: [
    {
      name: 'visitor_id',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'step',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'CTA click', value: 'cta_click' },
        { label: 'Signup', value: 'signup' },
        { label: 'Form complete', value: 'form_complete' },
        { label: 'Badge copy', value: 'badge_copy' },
        { label: 'Badge verify', value: 'badge_verify' },
      ],
    },
    {
      name: 'email',
      type: 'email',
      index: true,
      admin: {
        description: 'Null until the visitor signs up, then backfilled onto their earlier rows.',
      },
    },
  ],
};
