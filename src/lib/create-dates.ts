import { daysInsideRange, listRangeDays } from "@/lib/range-excludes";
import { addCalendarDays, buildSlotKey, isCalendarDay, type DateMode } from "@/lib/slots";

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
 * Days the create form would save as candidates right now.
 *
 * The title hint calls this so the sentence names the same days as submit.
 * Attendance (`intent: "fixed"`) returns none: that mode is a decided time,
 * not a candidate list. A reversed range, an empty specific-day list, and a
 * datetime field that is not a real half hour also return none.
 *
 * @param fields - Live create-form values.
 * @returns Unique candidate days in calendar order. Empty when nothing is filled.
 * @example
 * ```ts
 * filledCreateCandidateDays({
 *   intent: "schedule",
 *   dateMode: "range",
 *   rangeStart: "2026-12-23",
 *   rangeEnd: "2026-12-29",
 *   excludedDays: [],
 *   specificDays: [],
 *   specificDatetimes: [],
 *   newDate: "2026-12-23",
 *   newTimeMinutes: 600,
 * });
 * ```
 */
export function filledCreateCandidateDays(fields: {
  intent: "schedule" | "fixed";
  dateMode: DateMode;
  rangeStart: string;
  rangeEnd: string;
  excludedDays: readonly string[];
  specificDays: readonly string[];
  specificDatetimes: readonly string[];
  newDate: string;
  newTimeMinutes: number;
}): string[] {
  // A decided attendance time is not a candidate-day poll.
  if (fields.intent === "fixed") return [];
  if (fields.dateMode === "range") {
    const range = normalizeCreateRange(fields.rangeStart, fields.rangeEnd);
    if (!range) return [];
    const excluded = new Set(daysInsideRange(fields.excludedDays, range.start, range.end));
    return listRangeDays(range.start, range.end).filter((day) => !excluded.has(day));
  }
  if (fields.dateMode === "specific") {
    const days: string[] = [];
    for (const day of fields.specificDays) {
      if (!isCalendarDay(day) || days.includes(day)) continue;
      days.push(day);
    }
    return days.sort();
  }
  if (fields.dateMode === "datetimes") {
    const days: string[] = [];
    for (const key of datetimesForSubmit(
      fields.specificDatetimes,
      fields.newDate,
      fields.newTimeMinutes,
    )) {
      const day = key.slice(0, 10);
      // Two times on one day are still one candidate day.
      if (days.includes(day)) continue;
      days.push(day);
    }
    return days.sort();
  }
  // Attendance uses dateMode "fixed". Intent already returned; this is the same empty list.
  const noDays: string[] = [];
  return noDays;
}

/**
 * First and last of the days already filled on the create form.
 *
 * The title hint calls this after {@link filledCreateCandidateDays}. No days
 * means the hint must stay hidden.
 *
 * @param days - Candidate days, any order.
 * @returns Inclusive span, or null when the list is empty.
 * @example
 * ```ts
 * createCandidateDaySpan(["2026-12-29", "2026-12-23"]);
 * ```
 */
export function createCandidateDaySpan(
  days: readonly string[],
): { start: string; end: string } | null {
  if (days.length === 0) return null;
  const sorted = [...days].sort();
  return { start: sorted[0], end: sorted[sorted.length - 1] };
}

/**
 * Default date and time for the next candidate on the edit form.
 *
 * {@link CreateEventForm} calls this when the organizer opens edit. The
 * blank-form default of tomorrow at 10:00 ignores the event, so the fields
 * start on the day after the last candidate, at that event's start hour.
 *
 * @param edit - Stored candidates. `slotKeys` are the live grid.
 * @param fallbackDate - Used only when the event has no candidate day.
 * @returns The composer date and minutes from midnight.
 * @example
 * ```ts
 * nextComposerDefault({ slotKeys: ["2027-01-15T19:00"], timeStartMinutes: 19 * 60 }, "2026-12-28");
 * ```
 */
export function nextComposerDefault(
  edit: { slotKeys: readonly string[]; timeStartMinutes: number | null },
  fallbackDate: string,
): { date: string; minutes: number } {
  const days = [...new Set(edit.slotKeys.map((key) => key.slice(0, 10)))].sort();
  const lastDay = days[days.length - 1];
  // No live slot means the form still needs a day the organizer can add.
  if (!lastDay) {
    return { date: fallbackDate, minutes: edit.timeStartMinutes ?? 10 * 60 };
  }
  const onLast = edit.slotKeys.filter((key) => key.startsWith(lastDay)).sort();
  // lastDay came from these keys, so the first key on that day exists.
  /* v8 ignore next */
  const firstOnLast = onLast[0] ?? `${lastDay}T10:00`;
  const fromSlot = Number(firstOnLast.slice(11, 13)) * 60 + Number(firstOnLast.slice(14, 16));
  return {
    date: addCalendarDays(lastDay, 1),
    minutes: edit.timeStartMinutes ?? fromSlot,
  };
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
