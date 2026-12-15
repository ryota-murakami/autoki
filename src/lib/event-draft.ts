import { normalizeCreateRange } from "@/lib/create-dates";
import { readFixedBlocks, serializeFixedBlocks } from "@/lib/fixed-attendance";
import { excludedDaysColumn, normalizeExcludedDays } from "@/lib/range-excludes";
import {
  createSlotFailure,
  generateSlotKeys,
  hoursFromMinuteWindow,
  isCalendarDay,
  isSlotDuration,
  parseSpecificDatetimes,
  resolveSlotDuration,
  type DateMode,
} from "@/lib/slots";

/** Organizer titles stored on `events.title`. Longer text is rejected. */
export const EVENT_TITLE_MAX = 200;

/**
 * Longest range or specific-day list accepted on create and structural edit.
 *
 * Checked before slot generation so a multi-year range never walks every day.
 */
export const MAX_RANGE_DAYS = 366;

/**
 * Hard stop for candidates produced from one create or structural edit.
 *
 * A month of 30-minute business hours fits. A year of half-hour slots does not.
 */
export const MAX_CANDIDATE_SLOTS = 2_500;

/**
 * Body shared by create and by a full settings edit.
 *
 * The create form and the organizer edit form both send this shape.
 * A title-only edit omits {@link EventDraftInput.dateMode}.
 */
export type EventDraftInput = {
  title?: string;
  organizerTimezone?: string;
  dateMode?: string;
  rangeStart?: string;
  rangeEnd?: string;
  specificDays?: string[];
  /** A form sends a list. A double-encoded body sends the JSON text of that list. */
  specificDatetimes?: string | string[];
  fixedBlocks?: unknown;
  timeStart?: number;
  timeEnd?: number;
  timeStartMinutes?: number;
  timeEndMinutes?: number;
  slotDurationMinutes?: number;
  /** Schedule polls only. Omitted means たぶん stays allowed. `0` is off. */
  allowMaybe?: boolean | number;
  /**
   * Days inside a range to leave out. Ignored unless `dateMode` is `range`.
   * A missing field keeps every day.
   */
  excludedDays?: unknown;
};

export type EventDraftError =
  | "title_required"
  | "title_too_long"
  | "dates_required"
  | "timezone_invalid"
  | "time_invalid"
  | "window_too_short"
  | "times_passed"
  | "too_many";

/**
 * Columns written on insert and on a structural edit.
 *
 * `id`, the organizer key, and `createdAt` stay outside this object so an
 * edit cannot mint a new event.
 */
export type EventDraft = {
  title: string;
  organizerTimezone: string;
  dateMode: DateMode;
  rangeStart: string | null;
  rangeEnd: string | null;
  specificDays: string | null;
  specificDatetimes: string | null;
  timeStart: number;
  timeEnd: number;
  slotDurationMinutes: number;
  timeStartMinutes: number | null;
  timeEndMinutes: number | null;
  /** False hides たぶん. Fixed attendance is always true so 未定 stays. */
  allowMaybe: boolean;
  /**
   * JSON array of days left out of a range, or null when every day stays.
   * Other date modes always store null.
   */
  excludedDays: string | null;
};

/**
 * True for an IANA zone `Intl` can resolve.
 *
 * {@link readEventDraft} calls this so a multi-kilobyte timezone string is
 * not stored. Empty input is handled by the caller as a missing field.
 *
 * @param value - Trimmed `organizerTimezone`.
 * @returns Whether the zone is usable for slot math.
 */
function isIanaTimeZone(value: string): boolean {
  if (value.length > 64) return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * Inclusive civil-day count for a `yyyy-MM-dd` range.
 *
 * {@link readEventDraft} uses this before {@link generateSlotKeys}. A reversed
 * or impossible day returns null so the caller can answer `dates_required`.
 *
 * @param start - Range start.
 * @param end - Range end.
 * @returns Day count, or null when either day is not a real calendar day.
 */
function inclusiveDaySpan(start: string, end: string): number | null {
  // normalizeCreateRange only passes days that exist on the calendar.
  /* v8 ignore next */
  if (!isCalendarDay(start) || !isCalendarDay(end)) return null;
  if (start > end) return null;
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  // A real yyyy-MM-dd always parses as UTC midnight.
  /* v8 ignore next */
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

/**
 * Turn a create or edit body into the columns `events` stores.
 *
 * `POST /api/events` and `PATCH /api/events/:id/edit` both call this so the
 * two forms cannot drift. The clock passed in is the one {@link createSlotFailure}
 * uses to reject a grid that has already ended. Titles, zones, and day counts
 * are capped here so a huge body never becomes a huge slot list.
 *
 * @param body - JSON body. Title-only edits must not call this.
 * @param now - Instant compared with the end of every generated slot.
 * @returns The draft and its base slot keys, or a stable error code.
 * @example
 * ```ts
 * readEventDraft({ title: "Sync", organizerTimezone: "Asia/Tokyo", dateMode: "range", rangeStart: "2026-11-02", rangeEnd: "2026-11-03", timeStartMinutes: 540, timeEndMinutes: 1080, slotDurationMinutes: 60 }, new Date("2026-10-01T00:00:00Z"));
 * ```
 */
export function readEventDraft(
  body: EventDraftInput,
  now = new Date(),
): { ok: true; draft: EventDraft; slotKeys: string[] } | { ok: false; error: EventDraftError } {
  const dateMode = body.dateMode;
  const title = body.title?.replace(/[\u0000-\u001f\u007f]/g, "").trim() ?? "";

  if (!title) {
    return { ok: false, error: "title_required" };
  }
  if (title.length > EVENT_TITLE_MAX) {
    return { ok: false, error: "title_too_long" };
  }

  if (
    dateMode !== "range" &&
    dateMode !== "specific" &&
    dateMode !== "datetimes" &&
    dateMode !== "fixed"
  ) {
    return { ok: false, error: "dates_required" };
  }

  const organizerTimezone = body.organizerTimezone?.trim() ?? "";
  if (!organizerTimezone) {
    return { ok: false, error: "dates_required" };
  }
  if (!isIanaTimeZone(organizerTimezone)) {
    return { ok: false, error: "timezone_invalid" };
  }

  const fixed = dateMode === "fixed" ? readFixedBlocks(body.fixedBlocks) : null;
  // A fixed event stores its blocks in `specific_datetimes`. A bad block is not a grid.
  if (fixed && !fixed.ok) {
    return { ok: false, error: fixed.error };
  }

  const requestedDuration = isSlotDuration(body.slotDurationMinutes)
    ? body.slotDurationMinutes
    : 60;

  // Cap the raw list before parsing so a million junk strings never get walked.
  if (
    dateMode === "datetimes" &&
    Array.isArray(body.specificDatetimes) &&
    body.specificDatetimes.length > MAX_CANDIDATE_SLOTS
  ) {
    return { ok: false, error: "too_many" };
  }

  const specificDatetimes =
    dateMode === "datetimes" ? parseSpecificDatetimes(body.specificDatetimes) : [];

  if (dateMode === "datetimes" && specificDatetimes.length === 0) {
    return { ok: false, error: "dates_required" };
  }
  if (dateMode === "datetimes" && specificDatetimes.length > MAX_CANDIDATE_SLOTS) {
    return { ok: false, error: "too_many" };
  }

  let rangeDays = 0;
  // A start with no end is one day. A missing start stays dates_required.
  const normalizedRange =
    dateMode === "range" ? normalizeCreateRange(body.rangeStart, body.rangeEnd) : null;
  if (dateMode === "range") {
    if (!normalizedRange) return { ok: false, error: "dates_required" };
    const span = inclusiveDaySpan(normalizedRange.start, normalizedRange.end);
    if (span == null) return { ok: false, error: "dates_required" };
    if (span > MAX_RANGE_DAYS) return { ok: false, error: "too_many" };
    rangeDays = span;
  }

  const excluded =
    dateMode === "range" && normalizedRange
      ? normalizeExcludedDays(
          body.excludedDays,
          normalizedRange.start,
          normalizedRange.end,
          MAX_RANGE_DAYS,
        )
      : { ok: true as const, days: [] as string[] };
  if (!excluded.ok) return { ok: false, error: excluded.error };

  if (dateMode === "specific") {
    if (!body.specificDays || body.specificDays.length === 0) {
      return { ok: false, error: "dates_required" };
    }
    if (body.specificDays.length > MAX_RANGE_DAYS) {
      return { ok: false, error: "too_many" };
    }
    if (body.specificDays.some((day) => !isCalendarDay(day))) {
      return { ok: false, error: "dates_required" };
    }
  }

  const firstFixed = fixed?.ok ? fixed.blocks[0] : null;
  const timeStartMinutes =
    dateMode === "datetimes"
      ? 0
      : firstFixed
        ? firstFixed.startMinutes
        : (body.timeStartMinutes ?? (body.timeStart ?? 9) * 60);
  const timeEndMinutes =
    dateMode === "datetimes"
      ? 24 * 60
      : firstFixed
        ? firstFixed.endMinutes
        : (body.timeEndMinutes ?? (body.timeEnd ?? 18) * 60);

  if (dateMode !== "datetimes" && dateMode !== "fixed" && timeEndMinutes <= timeStartMinutes) {
    return { ok: false, error: "time_invalid" };
  }

  // Estimate the grid before generateSlotKeys allocates it.
  if (dateMode === "range" || dateMode === "specific") {
    const listedDays = body.specificDays?.length;
    // A missing specific-day list already returned dates_required, so this is never nullish.
    /* v8 ignore next */
    const specificCount = listedDays ?? 0;
    const days = dateMode === "range" ? rangeDays : specificCount;
    const minutes = timeEndMinutes - timeStartMinutes;
    const fitted = Math.min(requestedDuration, minutes);
    const perDay = Math.max(1, Math.floor(minutes / fitted));
    if (days * perDay > MAX_CANDIDATE_SLOTS) {
      return { ok: false, error: "too_many" };
    }
  }

  // A 20:00–20:30 window with a 60-minute choice is stored as 30 minutes.
  const slotDurationMinutes =
    dateMode === "datetimes"
      ? requestedDuration
      : firstFixed
        ? firstFixed.endMinutes - firstFixed.startMinutes
        : resolveSlotDuration({
            organizerTimezone,
            dateMode,
            timeStart: 0,
            timeEnd: 24,
            slotDurationMinutes: requestedDuration,
            timeStartMinutes,
            timeEndMinutes,
          });

  const { timeStart, timeEnd } = hoursFromMinuteWindow(timeStartMinutes, timeEndMinutes);

  const draft: EventDraft = {
    title,
    organizerTimezone,
    dateMode,
    rangeStart: normalizedRange?.start ?? null,
    rangeEnd: normalizedRange?.end ?? null,
    specificDays: dateMode === "specific" ? JSON.stringify(body.specificDays) : null,
    specificDatetimes:
      dateMode === "datetimes"
        ? JSON.stringify(specificDatetimes)
        : fixed?.ok
          ? serializeFixedBlocks(fixed.blocks)
          : null,
    timeStart,
    timeEnd,
    slotDurationMinutes,
    timeStartMinutes: dateMode === "datetimes" ? null : timeStartMinutes,
    timeEndMinutes: dateMode === "datetimes" ? null : timeEndMinutes,
    // Missing means the current default: people can still answer たぶん.
    allowMaybe: dateMode === "fixed" ? true : body.allowMaybe !== false && body.allowMaybe !== 0,
    excludedDays: dateMode === "range" ? excludedDaysColumn(excluded.days) : null,
  };

  const failure = createSlotFailure(draft, now);
  if (failure) return { ok: false, error: failure };

  return { ok: true, draft, slotKeys: generateSlotKeys(draft) };
}

/**
 * True when the client is saving the title and nothing else.
 *
 * The edit form sends this once answers exist. A full body always includes
 * {@link EventDraftInput.dateMode}, so a missing mode is the title-only path.
 *
 * @param body - Parsed JSON. The organizer key is ignored here.
 * @returns Whether {@link readEventDraft} should be skipped.
 * @example
 * ```ts
 * isTitleOnlyEdit({ title: "Dinner" });
 * ```
 */
export function isTitleOnlyEdit(body: EventDraftInput): boolean {
  return (
    body.dateMode == null &&
    body.fixedBlocks == null &&
    body.specificDays == null &&
    body.specificDatetimes == null &&
    body.rangeStart == null &&
    body.rangeEnd == null &&
    // A body that only names days to leave out is still a settings change.
    body.excludedDays == null
  );
}
