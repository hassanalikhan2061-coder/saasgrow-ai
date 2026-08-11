import type { CollectionConfig } from 'payload';

import { isStaff } from '../access/index';

/**
 * Founder signups.
 *
 * Deliberately NOT a Payload auth collection. Founders authenticate against the API
 * with HMAC session tokens, never against the Payload admin — keeping the two separate
 * is what stops a founder token from ever being usable as a staff credential.
 *
 * Access is staff-only across the board: everything a founder does to their own record
 * goes through the API using the local (server-side) Payload instance.
 */
export const Accounts: CollectionConfig = {
  slug: 'accounts',
  access: {
    read: isStaff,
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'verified', 'country', 'signup_source', 'createdAt'],
    group: 'People',
  },
  fields: [
    {
      name: 'email',
      type: 'email',
      required: true,
      unique: true,
      index: true,
    },
    {
      name: 'name',
      type: 'text',
    },
    {
      name: 'avatar_url',
      type: 'text',
    },
    {
      name: 'verified',
      type: 'checkbox',
      defaultValue: false,
      index: true,
    },
    {
      name: 'verified_at',
      type: 'date',
    },
    {
      name: 'last_login_at',
      type: 'date',
    },
    {
      // Which surface the signup came from (e.g. 'submit-flow', 'nav', 'dashboard').
      name: 'signup_source',
      type: 'text',
      index: true,
    },
    {
      // Two-letter country from the Cloudflare edge request. Resolved during SSR and
      // passed to islands as a prop — an island cannot read request geo itself.
      name: 'country',
      type: 'text',
      index: true,
    },
    {
      /**
       * First-touch attribution: captured in localStorage on landing, sent at signup,
       * and backfilled server-side ONLY when the account has no value yet. First touch
       * wins, so a later visit through a different campaign never overwrites it.
       */
      type: 'row',
      fields: [
        { name: 'utm_source', type: 'text', admin: { width: '33%' } },
        { name: 'utm_medium', type: 'text', admin: { width: '33%' } },
        { name: 'utm_campaign', type: 'text', admin: { width: '34%' } },
      ],
    },
    {
      /**
       * OTP state. Hidden from the admin UI: the hash is a credential, and the counters
       * are only meaningful to the rate limiter that maintains them.
       */
      name: 'otp_hash',
      type: 'text',
      admin: { hidden: true },
    },
    {
      name: 'otp_expires_at',
      type: 'date',
      admin: { hidden: true },
    },
    {
      name: 'otp_attempts',
      type: 'number',
      defaultValue: 0,
      admin: { hidden: true },
    },
    {
      name: 'otp_last_sent_at',
      type: 'date',
      admin: { hidden: true },
    },
  ],
};
