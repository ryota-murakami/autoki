import { createHash, timingSafeEqual } from "node:crypto";

/** Organizer keys and the analytics secret are short. Longer input is rejected. */
const SECRET_COMPARE_MAX = 256;

/**
 * Compare two secrets without leaking the expected value through early exit.
 *
 * Organizer-key checks and {@link analyticsSummaryAllowed} call this.
 * Both sides are hashed first so a short guess does not return faster than
 * a full-length wrong guess.
 *
 * @param provided - Untrusted value from the request.
 * @param expected - Server-side secret. Empty expected never matches.
 * @returns Whether the two values are the same.
 * @example
 * ```ts
 * secretsEqual(body.key, event.organizerKey);
 * ```
 */
export function secretsEqual(provided: string, expected: string): boolean {
  if (!expected || !provided) return false;
  // A multi-megabyte body must not spend the request hashing.
  if (provided.length > SECRET_COMPARE_MAX || expected.length > SECRET_COMPARE_MAX) {
    return false;
  }
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

/**
 * True when a request presented the organizer key for this event.
 *
 * Edit, confirm, slot changes, and results all call this. A missing or
 * non-string key is unauthorized. The stored key is never echoed back.
 *
 * @param expected - `events.organizer_key`.
 * @param provided - Body or query value.
 * @returns Whether the caller may change or read private results.
 * @example
 * ```ts
 * organizerKeyMatches(event.organizerKey, body.key);
 * ```
 */
export function organizerKeyMatches(expected: string, provided: unknown): boolean {
  if (typeof provided !== "string") return false;
  return secretsEqual(provided, expected);
}
