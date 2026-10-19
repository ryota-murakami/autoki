const FALLBACK_ZONE = "Asia/Tokyo";

/**
 * Starting time zone for a new event, and whether the picker should open.
 *
 * A group in one zone should not have to touch a time-zone control: the
 * creator's browser zone is already the right answer. Time-difference pages
 * pass `?tz=` and `?with=`, and that is when the picker needs to be visible.
 * {@link CreateEventForm} calls both helpers while it mounts.
 */

/**
 * Zone saved on the event when the visitor has not opened the picker.
 *
 * `?tz=` from a time-difference link wins. Otherwise the browser zone is
 * used. `UTC` means the browser did not report a local zone (common on
 * preview hosts), so the form keeps the previous Tokyo fallback instead of
 * publishing UTC slots.
 *
 * @param detected - Result of {@link detectTimezone}.
 * @param prefillTimezone - Sanitized `?tz=`, or null.
 * @returns IANA zone stored as `organizerTimezone`.
 * @example
 * ```ts
 * initialOrganizerTimezone("America/New_York", null);
 * ```
 */
export function initialOrganizerTimezone(
  detected: string,
  prefillTimezone: string | null,
): string {
  if (prefillTimezone) return prefillTimezone;
  if (!detected || detected === "UTC") return FALLBACK_ZONE;
  return detected;
}

/**
 * Zone the creator is actually in, after the UTC fallback.
 *
 * Compared with `?tz=` so a link that only repeats the creator's own zone
 * does not pop the picker open.
 */
function creatorHomeZone(detectedZone: string): string {
  if (!detectedZone || detectedZone === "UTC") return FALLBACK_ZONE;
  return detectedZone;
}

/**
 * Whether the create form should show the time-zone select on first paint.
 *
 * Stays closed for a single-zone group. Opens when a link names a guest
 * city in another zone, or when the suggested organizer zone is not the
 * creator's own zone.
 *
 * @param input.organizerZone - Zone the form will save.
 * @param input.detectedZone - Browser zone, before the UTC fallback.
 * @param input.prefillTimezone - Sanitized `?tz=`.
 * @param input.withTimezone - Sanitized `?with=`.
 * @returns `true` when the picker should start open.
 * @example
 * ```ts
 * shouldRevealTimezone({
 *   organizerZone: "Asia/Tokyo",
 *   detectedZone: "Asia/Tokyo",
 *   prefillTimezone: "Asia/Tokyo",
 *   withTimezone: "America/New_York",
 * });
 * ```
 */
export function shouldRevealTimezone(input: {
  organizerZone: string;
  detectedZone: string;
  prefillTimezone: string | null;
  withTimezone: string | null;
}): boolean {
  const home = creatorHomeZone(input.detectedZone);
  // Guest city from a time-difference page: the group does not share a zone.
  if (input.withTimezone && input.withTimezone !== input.organizerZone) return true;
  // Suggested organizer zone is not the creator's own zone.
  if (input.prefillTimezone && input.prefillTimezone !== home) return true;
  return false;
}
