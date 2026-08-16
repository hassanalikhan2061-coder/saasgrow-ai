/**
 * A reciprocal directory badge.
 *
 * Each badge lives in its own file under `data/badges/` and is discovered by glob, so
 * adding one is a new file rather than an edit to a shared list. That is what lets a
 * badge be added, reviewed and reverted independently — thirty pull requests against one
 * array would be thirty conflicts on the same lines.
 *
 * Filenames carry a numeric prefix purely to fix display order.
 */
export type Badge = {
  /** Tooltip and accessible name for the link. */
  title: string;
  href: string;
  src: string;
  alt: string;
  /**
   * INTRINSIC dimensions, supplied only as an aspect-ratio hint so the footer does not
   * reflow while remote images load. Rendered size is set in CSS, uniformly.
   */
  w?: number;
  h?: number;
};
