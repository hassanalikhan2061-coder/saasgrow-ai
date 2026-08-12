/**
 * In-memory fixed-window rate limiter.
 *
 * Deliberately process-local. It exists to blunt automated abuse of the OTP and
 * submission endpoints, not to enforce a business rule — the guarantees that actually
 * matter (daily submission quotas, funnel dedupe) are enforced by counting rows and by
 * unique indexes, which survive a restart and multiple instances. Keeping this layer
 * advisory is what stops it from becoming a source of truth it cannot be.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

// Bounded sweep so a long-running process cannot accumulate keys indefinitely.
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, 60_000).unref();

export type RateLimitResult = { allowed: boolean; retryAfterSeconds: number };

export function rateLimit(key: string, limit: number, windowSeconds: number): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  existing.count += 1;

  if (existing.count > limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000) };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

/** Test seam — the E2E suite exercises quota paths that would otherwise trip limits. */
export function resetRateLimits(): void {
  buckets.clear();
}
