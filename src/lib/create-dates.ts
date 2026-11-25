import { buildSlotKey, isCalendarDay } from "@/lib/slots";

/**
 * Pixels the fixed create bar occupies, including its error line.
 *
 * {@link datesCoveredByStickyBar} uses this so the day chips stay tappable.
 * The bar is `py-3` plus a full-width button, and grows when an error sits
 * above that button.
 */
export const CREATE_STICKY_BAR_PX = 132;

/**
 * Turn a range that may be missing its end into the days to save.
 *
 * {@link readEventDraft} and the create form call this before the
 * `dates_required` check. A start with no end is that one day, which is
 * what 決定 already stores after a single calendar tap. An end that is not
 * a calendar day, or a missing start, stays empty so the caller can still
 * answer `dates_required`. A reversed pair is returned unchanged so that
 * check still rejects it.
 *
 * @param start - Range start, `yyyy-MM-dd`, or empty.
 * @param end - Range end, `yyyy-MM-dd`, or empty.
 * @returns Both ends, or null when the start cannot be a candidate day.
 * @example
 * ```ts
 * normalizeCreateRange("2026-12-03", "");
 * ```
 */
export function normalizeCreateRange(
  start: string | null | undefined,
  end: string | null | undefined,
): { start: string; end: string } | null {
  const startDay = start?.trim() ?? "";
  if (!isCalendarDay(startDay)) return null;
  const endDay = end?.trim() ?? "";
  // No end was chosen. The start is the whole range.
  if (endDay === "") return { start: startDay, end: startDay };
  if (!isCalendarDay(endDay)) return null;
  return { start: startDay, end: endDay };
}

/**
 * Datetimes the create form will validate.
 *
 * The form calls this for the preview and for submit. The date and time
 * fields are already a choice: picking a day fires `create_date_pick` and
 * fills the field, but the list stayed empty until 追加, and submit then
 * failed with `dates_required`. A non-empty list is what 追加 stored and
 * wins, so a second time is not implied from the field.
 *
 * @param added - Datetimes already listed, `yyyy-MM-ddTHH:mm`.
 * @param date - Date field value, `yyyy-MM-dd`.
 * @param minutes - Time field, minutes from midnight. Only :00 and :30 are candidates.
 * @returns The list to validate. Empty only when nothing is a real day.
 * @example
 * ```ts
 * datetimesForSubmit([], "2026-11-29", 10 * 60);
 * ```
 */
export function datetimesForSubmit(
  added: readonly string[],
  date: string,
  minutes: number,
): string[] {
  if (added.length > 0) return [...added];
  if (!isCalendarDay(date)) return [];
  if (!Number.isFinite(minutes) || minutes < 0 || minutes >= 24 * 60) return [];
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  // The composer only offers half hours. Anything else is not a candidate.
  if (minute !== 0 && minute !== 30) return [];
  return [buildSlotKey(date, hour, minute)];
}

/**
 * Whether the date controls sit under the fixed create bar.
 *
 * The create form calls this on scroll. The bar used to cover the meeting
 * template's day chips on a desktop window, so the selected days were not
 * visible. True means the bar should stay hidden until the dates have
 * cleared it. Controls still below the viewport are not covered yet.
 *
 * @param rect - Date section, relative to the viewport.
 * @param viewportHeight - Layout viewport height in pixels.
 * @param barHeight - Reserved bar height. Defaults to {@link CREATE_STICKY_BAR_PX}.
 * @returns Whether the section and the bar overlap.
 * @example
 * ```ts
 * datesCoveredByStickyBar({ top: 841, bottom: 925 }, 900);
 * ```
 */
export function datesCoveredByStickyBar(
  rect: { top: number; bottom: number },
  viewportHeight: number,
  barHeight = CREATE_STICKY_BAR_PX,
): boolean {
  const barTop = viewportHeight - barHeight;
  return rect.bottom > barTop && rect.top < viewportHeight;
}
