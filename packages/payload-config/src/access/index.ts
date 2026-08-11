import type { Access } from 'payload';

/**
 * Access helpers.
 *
 * `users` is staff only — founder accounts live in the `accounts` collection and never
 * authenticate against Payload's admin. Anything a founder can reach goes through the
 * API's own HMAC session tokens, not Payload access control.
 */

export const isStaff: Access = ({ req }) => Boolean(req.user);

export const isStaffOrPublished: Access = ({ req }) => {
  if (req.user) return true;
  return { status: { equals: 'approved' } };
};

export const denyAll: Access = () => false;
