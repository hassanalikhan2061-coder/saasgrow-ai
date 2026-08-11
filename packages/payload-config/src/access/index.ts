import type { Access } from 'payload';

/**
 * Access helpers.
 *
 * `users` is staff only. Founder accounts live in the `accounts` collection and never
 * authenticate against Payload's admin — everything a maker can reach goes through the
 * API's own HMAC session tokens using a local Payload instance, so a founder session can
 * never be replayed as a staff one.
 */

export const isStaff: Access = ({ req }) => Boolean(req.user);

/** Anonymous readers see approved listings only; staff see everything. */
export const isStaffOrApproved: Access = ({ req }) => {
  if (req.user) return true;
  return { status: { equals: 'approved' } };
};

export const denyAll: Access = () => false;
