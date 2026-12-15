import { isCalendarDay, listCalendarDays } from "@/lib/slots";

/**
 * Inclusive civil-day count for a `yyyy-MM-dd` range.
 *
 * The create form and {@link normalizeExcludedDays} call this before they
 * list days. A reversed range or a day that is not on the calendar returns null.
 *
 * @param start - Range start.
 * @param end - Range end.
 * @returns Day count, or null when the range cannot be listed.
 * @example
 * ```ts
 * inclusiveRangeDayCount("2026-01-15", "2026-01-19");
 * ```
 */
export function inclusiveRangeDayCount(start: string, end: string): number | null {
  if (!isCalendarDay(start) || !isCalendarDay(end) || start > end) return null;
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

/**
 * Every civil day from `start` through `end`, inclusive.
 *
 * The range-day chips call this. An unusable range returns an empty list.
 *
 * @param start - Range start, `yyyy-MM-dd`.
 * @param end - Range end, `yyyy-MM-dd`.
 * @returns Days in order, or none.
 * @example
 * ```ts
 * listRangeDays("2026-01-15", "2026-01-17");
 * ```
 */
export function listRangeDays(start: string, end: string): string[] {
  const count = inclusiveRangeDayCount(start, end);
  if (count == null) return [];
  return listCalendarDays(start, count);
}

/**
 * Keep calendar days that sit inside a range.
 *
 * The create form calls this when the organizer moves the range, so a day
 * they left out stays left out only while it is still inside the new span.
 *
 * @param days - Days the organizer already left out.
 * @param start - Range start.
 * @param end - Range end.
 * @returns Unique in-range days, in the order they were given.
 * @example
 * ```ts
 * daysInsideRange(["2026-01-17", "2026-02-01"], "2026-01-15", "2026-01-19");
 * ```
 */
export function daysInsideRange(
  days: readonly string[],
  start: string,
  end: string,
): string[] {
  if (inclusiveRangeDayCount(start, end) == null) return [];
  const kept: string[] = [];
  for (const day of days) {
    if (!isCalendarDay(day) || day < start || day > end) continue;
    if (!kept.includes(day)) kept.push(day);
  }
  return kept;
}

export type NormalizeExcludedDaysResult =
  | { ok: true; days: string[] }
  | { ok: false; error: "too_many" };

/**
 * Turn a create or edit body field into the days stored on `excluded_days`.
 *
 * {@link readEventDraft} calls this for a range. A missing field, a non-array,
 * and days outside the range are ignored. A list longer than `maxDays` is
 * rejected before any day is parsed.
 *
 * @param value - Raw `excludedDays` from the JSON body.
 * @param start - Normalized range start.
 * @param end - Normalized range end.
 * @param maxDays - Same cap as the range itself.
 * @returns Sorted unique days, or `too_many`.
 * @example
 * ```ts
 * normalizeExcludedDays(["2026-01-17"], "2026-01-15", "2026-01-19", 366);
 * ```
 */
export function normalizeExcludedDays(
  value: unknown,
  start: string,
  end: string,
  maxDays: number,
): NormalizeExcludedDaysResult {
  if (inclusiveRangeDayCount(start, end) == null) return { ok: true, days: [] };
  if (value == null || !Array.isArray(value)) return { ok: true, days: [] };
  if (value.length > maxDays) return { ok: false, error: "too_many" };

  const days: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !isCalendarDay(item)) continue;
    if (item < start || item > end) continue;
    if (days.includes(item)) continue;
    days.push(item);
  }
  days.sort();
  return { ok: true, days };
}

/**
 * Column text for `events.excluded_days`.
 *
 * Create and structural edit write this. An empty list is null so a new
 * event with nothing left out matches a row from before the column.
 *
 * @param days - Sorted days from {@link normalizeExcludedDays}.
 * @returns JSON text, or null when every day stays.
 * @example
 * ```ts
 * excludedDaysColumn(["2026-01-17"]);
 * ```
 */
export function excludedDaysColumn(days: readonly string[]): string | null {
  if (days.length === 0) return null;
  return JSON.stringify(days);
}

/**
 * How many days a stored `excluded_days` value names.
 *
 * `POST /api/events` calls this when it records `create_range_exclude`.
 * Null, bad JSON, and a non-array count as zero so analytics cannot fail
 * the create that already inserted.
 *
 * @param raw - Column text.
 * @returns The array length, or zero.
 * @example
 * ```ts
 * excludedDayCount('["2026-01-17"]');
 * ```
 */
export function excludedDayCount(raw: string | null | undefined): number {
  if (!raw) return 0;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}
