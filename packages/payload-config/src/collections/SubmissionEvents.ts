import type { CollectionConfig } from 'payload';

import { isStaff } from '../access/index';

/**
 * Timeline of everything that happened to a submission.
 *
 * The split between `message` and `data` is a privacy boundary, not a formatting one:
 *
 *   message — SUBMITTER-VISIBLE. Rendered in the maker dashboard timeline. Must stay
 *             neutral and must never contain a score, a threshold, or model reasoning.
 *   data    — ADMIN-ONLY. Scores, thresholds, rejection reasons, raw review objects.
 *
 * A rejection therefore reads as a plain "this didn't meet our listing criteria" to the
 * maker while the actual number lives in `data` where staff can audit it.
 */
export const SubmissionEvents: CollectionConfig = {
  slug: 'submission_events',
  access: {
    read: isStaff,
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  admin: {
    useAsTitle: 'type',
    defaultColumns: ['type', 'tool', 'actor', 'createdAt'],
    group: 'Submissions',
  },
  fields: [
    {
      name: 'tool',
      type: 'relationship',
      relationTo: 'tools',
      required: true,
      index: true,
    },
    {
      name: 'type',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'Submitted', value: 'submitted' },
        { label: 'Prescreen passed', value: 'prescreen_passed' },
        { label: 'Prescreen rejected', value: 'prescreen_rejected' },
        { label: 'Published', value: 'published' },
        { label: 'Edited', value: 'edited' },
        { label: 'Re-queued', value: 'requeued' },
        { label: 'Badge verified', value: 'badge_verified' },
        { label: 'Badge missing', value: 'badge_missing' },
        { label: 'Badge warning sent', value: 'badge_warned' },
        { label: 'Unpublished', value: 'unpublished' },
        { label: 'Needs changes', value: 'needs_changes' },
      ],
    },
    {
      name: 'actor',
      type: 'select',
      defaultValue: 'system',
      options: [
        { label: 'Maker', value: 'maker' },
        { label: 'Staff', value: 'staff' },
        { label: 'System', value: 'system' },
      ],
    },
    {
      name: 'message',
      type: 'text',
      admin: {
        description:
          'SUBMITTER-VISIBLE. Neutral wording only — never a score, threshold, or ' +
          'model rationale.',
      },
    },
    {
      name: 'data',
      type: 'json',
      admin: {
        description: 'Admin-only. Scores, thresholds and raw review objects belong here.',
      },
    },
  ],
};
