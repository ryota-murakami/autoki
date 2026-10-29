import type { NextRequest } from "next/server";

type Bucket = number[];

const buckets = new Map<string, Bucket>();

/** Drop the oldest buckets once the isolate has seen too many keys. */
const MAX_BUCKETS = 5_000;

/**
 * Record one hit in a sliding window.
 *
 * Write routes call this with a bucket name plus {@link clientKey}.
 * State lives in the isolate, so a second Vercel instance has its own window.
 *
 * @param key - Bucket id, including the client address.
 * @param limit - How many hits are allowed inside {@link windowMs}.
 * @param windowMs - Window length in milliseconds.
 * @param now - Clock, injected by tests.
 * @returns Whether the hit is allowed, and when to retry if it is not.
 * @example
 * ```ts
 * takeRateLimit("create:203.0.113.5", 10, 60_000);
 * ```
 */
export function takeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): { ok: true } | { ok: false; retryAfterSeconds: number } {
  const previous = buckets.get(key) ?? [];
  const fresh = previous.filter((hit) => now - hit < windowMs);
  if (fresh.length >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((fresh[0] + windowMs - now) / 1000));
    buckets.set(key, fresh);
    return { ok: false, retryAfterSeconds };
  }
  fresh.push(now);
  buckets.set(key, fresh);
  // A flood of distinct keys must not grow the map without bound.
  if (buckets.size > MAX_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest !== undefined) buckets.delete(oldest);
  }
  return { ok: true };
}

/**
 * Clear in-memory windows.
 *
 * Tests call this so one file cannot exhaust a bucket used by another.
 *
 * @example
 * ```ts
 * resetRateLimitsForTests();
 * ```
 */
export function resetRateLimitsForTests(): void {
  buckets.clear();
}

/**
 * Client address used only as a rate-limit key.
 *
 * Vercel sets `x-forwarded-for`. The first hop is the caller. The value is
 * truncated and is never stored on an event or analytics row.
 *
 * @param request - Incoming request, or any object with the same header getter.
 * @returns A short key. Missing headers share the `unknown` bucket.
 * @example
 * ```ts
 * clientKey(request);
 * ```
 */
export function clientKey(request: {
  headers: { get(name: string): string | null };
}): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim() ?? "";
  const ip = first || request.headers.get("x-real-ip")?.trim() || "unknown";
  return ip.slice(0, 64);
}

/**
 * One-minute window used by event and analytics writes.
 *
 * Routes pass this with their own limit.
 */
export const RATE_WINDOW_MS = 60_000;

/**
 * Stop a write that has already exceeded its window.
 *
 * {@link guardWrite} calls this before reading the body.
 *
 * @param request - Incoming request.
 * @param bucket - `create`, `answer`, `edit`, or `analytics`.
 * @param limit - Hits allowed per {@link RATE_WINDOW_MS} for this client.
 * @returns A 429 response, or null when the request may continue.
 */
export function rateLimitResponse(
  request: NextRequest,
  bucket: string,
  limit: number,
): { retryAfterSeconds: number } | null {
  const decision = takeRateLimit(
    `${bucket}:${clientKey(request)}`,
    limit,
    RATE_WINDOW_MS,
  );
  if (decision.ok) return null;
  return { retryAfterSeconds: decision.retryAfterSeconds };
}
