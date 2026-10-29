import { readFixedBlocks, serializeFixedBlocks } from "@/lib/fixed-attendance";
import {
  createSlotFailure,
  generateSlotKeys,
  hoursFromMinuteWindow,
  isSlotDuration,
  parseSpecificDatetimes,
  resolveSlotDuration,
  type DateMode,
} from "@/lib/slots";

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
  specificDatetimes?: string[];
  fixedBlocks?: unknown;
  timeStart?: number;
  timeEnd?: number;
  timeStartMinutes?: number;
  timeEndMinutes?: number;
  slotDurationMinutes?: number;
};

export type EventDraftError =
  | "title_required"
  | "dates_required"
  | "time_invalid"
  | "window_too_short"
  | "times_passed";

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
};

/**
 * Turn a create or edit body into the columns `events` stores.
 *
 * `POST /api/events` and `PATCH /api/events/:id/edit` both call this so the
 * two forms cannot drift. The clock passed in is the one {@link createSlotFailure}
 * uses to reject a grid that has already ended.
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

  if (!body.title?.trim()) {
    return { ok: false, error: "title_required" };
  }

  if (
    dateMode !== "range" &&
    dateMode !== "specific" &&
    dateMode !== "datetimes" &&
    dateMode !== "fixed"
  ) {
    return { ok: false, error: "dates_required" };
  }

  if (!body.organizerTimezone?.trim()) {
    return { ok: false, error: "dates_required" };
  }

  const fixed = dateMode === "fixed" ? readFixedBlocks(body.fixedBlocks) : null;
  // A fixed event stores its blocks in `specific_datetimes`. A bad block is not a grid.
  if (fixed && !fixed.ok) {
    return { ok: false, error: fixed.error };
  }

  const requestedDuration = isSlotDuration(body.slotDurationMinutes)
    ? body.slotDurationMinutes
    : 60;

  const specificDatetimes =
    dateMode === "datetimes" ? parseSpecificDatetimes(body.specificDatetimes) : [];

  if (dateMode === "datetimes" && specificDatetimes.length === 0) {
    return { ok: false, error: "dates_required" };
  }

  if (dateMode === "range" && (!body.rangeStart || !body.rangeEnd)) {
    return { ok: false, error: "dates_required" };
  }

  if (dateMode === "specific" && (!body.specificDays || body.specificDays.length === 0)) {
    return { ok: false, error: "dates_required" };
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

  // A 20:00–20:30 window with a 60-minute choice is stored as 30 minutes.
  const slotDurationMinutes =
    dateMode === "datetimes"
      ? requestedDuration
      : firstFixed
        ? firstFixed.endMinutes - firstFixed.startMinutes
        : resolveSlotDuration({
            organizerTimezone: body.organizerTimezone,
            dateMode,
            timeStart: 0,
            timeEnd: 24,
            slotDurationMinutes: requestedDuration,
            timeStartMinutes,
            timeEndMinutes,
          });

  const { timeStart, timeEnd } = hoursFromMinuteWindow(timeStartMinutes, timeEndMinutes);

  const draft: EventDraft = {
    title: body.title.trim(),
    organizerTimezone: body.organizerTimezone,
    dateMode,
    rangeStart: dateMode === "range" ? body.rangeStart ?? null : null,
    rangeEnd: dateMode === "range" ? body.rangeEnd ?? null : null,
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
  return body.dateMode == null && body.fixedBlocks == null && body.specificDays == null && body.specificDatetimes == null && body.rangeStart == null && body.rangeEnd == null;
}
