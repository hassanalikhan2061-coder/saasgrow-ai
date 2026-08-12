import { db } from './payload';

/**
 * Submission timeline entries.
 *
 * `message` is SUBMITTER-VISIBLE and `data` is ADMIN-ONLY. That split is the mechanism
 * that keeps a score out of everything a free submitter reads: scores, thresholds and
 * raw review objects go in `data`, and the maker sees neutral wording.
 */
export async function recordEvent(
  toolId: string | number,
  type: string,
  options: { actor?: 'maker' | 'staff' | 'system'; message?: string; data?: unknown } = {},
): Promise<void> {
  const payload = await db();

  await payload.create({
    collection: 'submission_events',
    data: {
      tool: toolId,
      type,
      actor: options.actor ?? 'system',
      ...(options.message ? { message: options.message } : {}),
      ...(options.data ? { data: options.data } : {}),
    },
  });
}
