import { eachDayOfInterval, format, parseISO, startOfDay } from "date-fns";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import {
  answerStateAt,
  MAYBE_SCORE,
  YES_SCORE,
  type SlotAnswers,
} from "@/lib/availability";
import { fixedBlockDuration, parseFixedBlocks } from "@/lib/fixed-attendance";
import type { Locale } from "@/lib/i18n/messages";
import { labelForZone } from "@/lib/time-diff/cities";

export const SLOT_DURATION_MINUTES = [30, 60, 90, 120] as const;
export type SlotDurationMinutes = (typeof SLOT_DURATION_MINUTES)[number];
export type DateMode = "range" | "specific" | "datetimes" | "fixed";

const DATETIME_KEY = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

/**
 * True when a value is an allowed slot length.
 *
 * @param value - Unknown create-form / API input.
 */
export function isSlotDuration(value: unknown): value is SlotDurationMinutes {
  return (
    value === 30 || value === 60 || value === 90 || value === 120
  );
}

/**
 * Legacy hourly key (`YYYY-MM-DDTHH`) or minute key (`YYYY-MM-DDTHH:mm`).
 *
 * Omitting `minute` keeps the pre-maybe hourly format so existing answers
 * still match generated keys on old events.
 *
 * @param date - Organizer calendar day `yyyy-MM-dd`.
 * @param hour - 0–23.
 * @param minute - When set, always emit `HH:mm` (including `:00`).
 * @example buildSlotKey("2026-09-10", 9)
 */
export function buildSlotKey(date: string, hour: number, minute?: number): string {
  if (minute == null) {
    return `${date}T${pad2(hour)}`;
  }
  return `${date}T${pad2(hour)}:${pad2(minute)}`;
}

/**
 * Parse legacy `T09` and new `T09:30` keys.
 *
 * @param slotKey - Organizer slot key.
 * @returns Date plus hour/minute (minute defaults to 0).
 * @example parseSlotKey("2026-09-10T09")
 */
export function parseSlotKey(slotKey: string): {
  date: string;
  hour: number;
  minute: number;
} {
  const [date, timePart = "0"] = slotKey.split("T");
  const [hourPart, minutePart] = timePart.split(":");
  return {
    date,
    hour: Number(hourPart),
    minute: minutePart == null || minutePart === "" ? 0 : Number(minutePart),
  };
}

export type EventSlotConfig = {
  organizerTimezone: string;
  dateMode: DateMode | string;
  rangeStart?: string | null;
  rangeEnd?: string | null;
  specificDays?: string | null;
  specificDatetimes?: string | null;
  timeStart: number;
  timeEnd: number;
  slotDurationMinutes?: number | null;
  timeStartMinutes?: number | null;
  timeEndMinutes?: number | null;
  /** JSON from `events.added_slots`, or already parsed. Null on rows created before edits. */
  addedSlots?: string | AddedSlotRecord[] | null;
  /** JSON from `events.removed_slots`. Keys listed here drop out of the base grid. */
  removedSlots?: string | string[] | null;
  /**
   * Days inside a range that are not candidates. JSON text or a list.
   * Null and omission keep every day, including rows from before the column.
   */
  excludedDays?: string | readonly unknown[] | null;
};

/**
 * One candidate appended after the event was created.
 *
 * `addedAt` is the UTC instant the organizer added it. Overlap uses it so
 * people who answered earlier stay unanswered on that slot.
 */
export type AddedSlotRecord = {
  slotKey: string;
  addedAt: string;
};

/**
 * Events created before duration / minute columns stay hourly `T09` keys.
 *
 * @param config - Event row or create payload.
 */
export function isLegacyHourlyEvent(config: EventSlotConfig): boolean {
  return (
    config.dateMode !== "datetimes" &&
    config.dateMode !== "fixed" &&
    config.slotDurationMinutes == null &&
    config.timeStartMinutes == null &&
    config.timeEndMinutes == null
  );
}

/**
 * Length of one generated slot, in minutes.
 *
 * Old rows with no stored length stay 60. A window shorter than the chosen
 * length shrinks to that window, so 20:00–20:30 with a 60-minute choice is
 * stored as one 30-minute slot. {@link generateBaseSlotKeys} and the create
 * API both read this. Datetime events and legacy hourly rows keep the chosen
 * length. A longer window still drops a trailing piece that is shorter than
 * one full slot, because an event has a single length.
 *
 * @param config - Event row or create payload.
 * @returns Positive minute length, at most one day.
 * @example
 * ```ts
 * resolveSlotDuration({
 *   organizerTimezone: "Asia/Tokyo",
 *   dateMode: "range",
 *   timeStart: 20,
 *   timeEnd: 21,
 *   slotDurationMinutes: 60,
 *   timeStartMinutes: 20 * 60,
 *   timeEndMinutes: 20 * 60 + 30,
 * });
 * ```
 */
export function resolveSlotDuration(config: EventSlotConfig): number {
  const chosen = chosenSlotDuration(config);
  // Individual clocks and pre-migration hours are not clipped to a window.
  if (config.dateMode === "datetimes" || isLegacyHourlyEvent(config)) {
    return chosen;
  }
  const { start, end } = resolveTimeWindow(config);
  return durationThatFitsWindow(start, end, chosen);
}

/**
 * Slot length the visitor picked, before a short window clips it.
 *
 * {@link resolveSlotDuration} calls this. Empty or non-preset values stay 60
 * so a legacy row and a bad payload do not invent a new length. A fitted
 * length that is not 30, 60, 90, or 120 (a 45-minute window) is kept so the
 * stored column still matches the window.
 *
 * @param config - Event row or create payload.
 * @returns Minutes, falling back to 60 only when nothing usable is stored.
 */
export function chosenSlotDuration(config: EventSlotConfig): number {
  const value = config.slotDurationMinutes;
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.min(24 * 60, Math.round(value));
  }
  return 60;
}

/**
 * Shrink a slot so it ends at the window when the choice does not fit.
 *
 * {@link resolveSlotDuration} calls this for range and specific-day events.
 * A longer window returns `durationMinutes` unchanged, so a leftover tail
 * shorter than one full slot is not turned into an extra candidate.
 *
 * @param startMinutes - Window start, minutes from midnight.
 * @param endMinutes - Window end, exclusive, minutes from midnight.
 * @param durationMinutes - Chosen slot length.
 * @returns The length to step and to store.
 * @example
 * ```ts
 * durationThatFitsWindow(20 * 60, 20 * 60 + 30, 60);
 * ```
 */
export function durationThatFitsWindow(
  startMinutes: number,
  endMinutes: number,
  durationMinutes: number,
): number {
  const span = endMinutes - startMinutes;
  if (!(span > 0) || !(durationMinutes > 0)) return durationMinutes;
  // The whole window is the slot. 20:00–20:30 with 60 minutes becomes 30.
  if (span < durationMinutes) return span;
  return durationMinutes;
}

/**
 * End of a fresh time window: one slot after the start.
 *
 * {@link CreateEventForm} calls this while the visitor has not picked an end.
 * The result is capped at 24:00 so a 23:30 start with a 60-minute slot stays
 * on the clock. A manual end, or an occasion template, replaces this.
 *
 * @param startMinutes - Window start, minutes from midnight.
 * @param slotDurationMinutes - Chosen slot length. Non-presets count as 60.
 * @returns Minutes from midnight, at most 1440.
 * @example
 * ```ts
 * defaultTimeEndMinutes(20 * 60, 60);
 * ```
 */
export function defaultTimeEndMinutes(
  startMinutes: number,
  slotDurationMinutes: number,
): number {
  const start = Number.isFinite(startMinutes) ? Math.max(0, Math.round(startMinutes)) : 9 * 60;
  const span = isSlotDuration(slotDurationMinutes) ? slotDurationMinutes : 60;
  return Math.min(24 * 60, start + span);
}

/**
 * Time window as minutes from midnight.
 *
 * Falls back to integer hours so pre-migration rows keep 9–18 → 09:00–18:00.
 *
 * @param config - Event row or create payload.
 */
export function resolveTimeWindow(config: EventSlotConfig): {
  start: number;
  end: number;
} {
  const start = config.timeStartMinutes ?? config.timeStart * 60;
  const end = config.timeEndMinutes ?? config.timeEnd * 60;
  return { start, end };
}

/**
 * Individual candidate keys from JSON or an already-parsed list.
 *
 * @param raw - `specific_datetimes` column or API array.
 * @returns Deduped `YYYY-MM-DDTHH:mm` keys with :00/:30 only.
 */
export function parseSpecificDatetimes(
  raw: string | string[] | null | undefined,
): string[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  const keys: string[] = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const match = DATETIME_KEY.exec(item);
    if (!match) continue;
    const minute = Number(match[3]);
    // Only :00 and :30 starts are offered on the create form.
    if (minute !== 0 && minute !== 30) continue;
    const hour = Number(match[2]);
    // The key regex only captures \d{2}, so the hour cannot be negative.
    /* v8 ignore next */
    if (hour < 0) continue;
    if (hour > 23) continue;
    keys.push(item);
  }
  return [...new Set(keys)].sort();
}

const STORED_SLOT_KEY = /^(\d{4}-\d{2}-\d{2})T(\d{2})(?::(\d{2}))?$/;

/**
 * True for `YYYY-MM-DD` that exists on the calendar.
 *
 * Day-add and slot canonicalization both call this so `2026-02-31` never
 * becomes a candidate.
 *
 * @param value - Date portion of a slot key.
 * @returns Whether that civil day exists.
 */
export function isCalendarDay(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Order slot keys by organizer wall-clock, legacy `THH` and `THH:mm` together.
 *
 * {@link generateSlotKeys} calls this after merging post-create additions.
 *
 * @param a - Slot key.
 * @param b - Slot key.
 * @returns Negative when `a` is earlier.
 */
export function compareSlotKeys(a: string, b: string): number {
  const left = parseSlotKey(a);
  const right = parseSlotKey(b);
  if (left.date !== right.date) return left.date < right.date ? -1 : 1;
  if (left.hour !== right.hour) return left.hour - right.hour;
  return left.minute - right.minute;
}

/**
 * Read `added_slots` JSON into records.
 *
 * {@link generateSlotKeys} and the organizer edit API both call this.
 * Bad JSON or unknown shapes become an empty list so an old row still loads.
 *
 * @param raw - Column text or an already-parsed list.
 * @returns Deduped records. The last duplicate key wins.
 */
export function parseAddedSlots(
  raw: string | AddedSlotRecord[] | null | undefined,
): AddedSlotRecord[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  const byKey = new Map<string, AddedSlotRecord>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const slotKey = (item as { slotKey?: unknown }).slotKey;
    const addedAt = (item as { addedAt?: unknown }).addedAt;
    if (typeof slotKey !== "string" || typeof addedAt !== "string") continue;
    if (!STORED_SLOT_KEY.test(slotKey)) continue;
    if (Number.isNaN(Date.parse(addedAt))) continue;
    byKey.set(slotKey, { slotKey, addedAt });
  }
  return [...byKey.values()];
}

/**
 * Read `removed_slots` JSON into slot keys.
 *
 * @param raw - Column text or an already-parsed list.
 * @returns Keys the organizer removed from the original grid.
 */
export function parseRemovedSlots(
  raw: string | string[] | null | undefined,
): string[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  const keys: string[] = [];
  for (const item of list) {
    if (typeof item !== "string" || !STORED_SLOT_KEY.test(item)) continue;
    if (!keys.includes(item)) keys.push(item);
  }
  return keys;
}

/**
 * Read `excluded_days` into calendar days.
 *
 * {@link getEventDays} calls this for a range. Bad JSON, numbers, and
 * impossible days are dropped so a broken column does not hide the range.
 * Duplicate days collapse. Order is the stored order.
 *
 * @param raw - Column text, an already-parsed list, or null.
 * @returns `yyyy-MM-dd` values that exist on the calendar.
 * @example
 * ```ts
 * parseExcludedDays('["2026-01-17","nope"]');
 * ```
 */
export function parseExcludedDays(
  raw: string | readonly unknown[] | null | undefined,
): string[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  const days: string[] = [];
  for (const item of list) {
    if (typeof item !== "string" || !isCalendarDay(item)) continue;
    if (!days.includes(item)) days.push(item);
  }
  return days;
}

/**
 * Map of slot key → when the organizer added it, limited to slots still shown.
 *
 * {@link loadEventResult} passes this into {@link computeOverlap} so a person
 * who answered before the add is unanswered, not "no".
 *
 * @param config - Event row.
 * @param slotKeys - Current candidates from {@link generateSlotKeys}.
 * @returns Added instants for slots that are still on the event.
 */
export function addedAtForSlots(
  config: EventSlotConfig,
  slotKeys: string[],
): Record<string, string> {
  const current = new Set(slotKeys);
  const map: Record<string, string> = {};
  for (const item of parseAddedSlots(config.addedSlots)) {
    if (!current.has(item.slotKey)) continue;
    map[item.slotKey] = item.addedAt;
  }
  return map;
}

/**
 * True when this person has not seen a slot that was added after they answered.
 *
 * The results table and {@link computeOverlap} both call this. A blank cell
 * on an original slot stays 不可. A blank cell on a later addition stays
 * unanswered until they submit again (`createdAt` moves forward). An explicit
 * `"unanswered"` or `"no"` mark is not this case — callers read that value
 * itself.
 *
 * @param slotKey - Candidate being rendered.
 * @param answered - Their stored mark map.
 * @param createdAt - When they last submitted. Missing keeps the old "blank means 不可".
 * @param addedAtBySlot - From {@link addedAtForSlots}.
 * @returns Whether a missing key should show as unanswered.
 */
export function isUnansweredAddedSlot(
  slotKey: string,
  answered: SlotAnswers | undefined,
  createdAt: string | undefined,
  addedAtBySlot: Record<string, string> | undefined,
): boolean {
  if (answered?.[slotKey]) return false;
  const addedAt = addedAtBySlot?.[slotKey];
  if (!addedAt || !createdAt) return false;
  return createdAt < addedAt;
}

/**
 * Fill the answer grid for someone reopening a saved response.
 *
 * The availability GET handler calls this before the form renders. A legacy
 * row only stored yes / maybe, so a missing original slot becomes 不可 and
 * still looks like 不可. A slot added after that submit becomes unanswered,
 * the same rule {@link isUnansweredAddedSlot} uses on the results table.
 * Explicit no and unanswered marks are kept as stored.
 *
 * @param stored - {@link parseAvailabilitySlots} output. Omissions are legacy blanks.
 * @param slotKeys - Current candidates from {@link generateSlotKeys}.
 * @param createdAt - When they last submitted.
 * @param addedAtBySlot - From {@link addedAtForSlots}.
 * @returns One mark per current slot, safe to show and to submit again.
 * @example
 * ```ts
 * hydrateStoredAnswers({ "2026-10-19T09:00": "yes" }, ["2026-10-19T09:00", "2026-10-19T10:00"], "2026-10-01T00:00:00.000Z");
 * ```
 */
export function hydrateStoredAnswers(
  stored: SlotAnswers,
  slotKeys: readonly string[],
  createdAt: string | undefined,
  addedAtBySlot?: Record<string, string>,
): SlotAnswers {
  const next: SlotAnswers = {};
  for (const key of slotKeys) {
    // `T17` and `T17:00` are the same clock, so a format change keeps the mark.
    const value = answerStateAt(stored, key);
    // Already stored, including an explicit 不可 or 未回答.
    if (value === "yes" || value === "maybe" || value === "no" || value === "unanswered") {
      next[key] = value;
      continue;
    }
    next[key] = isUnansweredAddedSlot(key, stored, createdAt, addedAtBySlot)
      ? "unanswered"
      : "no";
  }
  return next;
}

/**
 * Build the original candidate keys, ignoring later adds and removals.
 *
 * Create-time validation and {@link generateSlotKeys} call this. Post-create
 * edits must not change keys that were stored with the first answers.
 *
 * @param config - Event row or in-memory create payload.
 * @returns Organizer slot keys in wall-clock order.
 * @example
 * ```ts
 * generateBaseSlotKeys(config);
 * ```
 */
export function generateBaseSlotKeys(config: EventSlotConfig): string[] {
  // A decided block is the whole visit, not a row of slot-length cells.
  if (config.dateMode === "fixed") {
    return parseFixedBlocks(config.specificDatetimes).map((block) => block.slotKey);
  }
  if (config.dateMode === "datetimes") {
    return parseSpecificDatetimes(config.specificDatetimes);
  }

  const days = getEventDays(config);
  const slots: string[] = [];

  // Pre-migration events must keep `YYYY-MM-DDTHH` so stored answers match.
  if (isLegacyHourlyEvent(config)) {
    for (const day of days) {
      const date = format(day, "yyyy-MM-dd");
      for (let hour = config.timeStart; hour < config.timeEnd; hour++) {
        slots.push(buildSlotKey(date, hour));
      }
    }
    return slots;
  }

  const duration = resolveSlotDuration(config);
  const { start, end } = resolveTimeWindow(config);

  for (const day of days) {
    const date = format(day, "yyyy-MM-dd");
    // Step by the fitted length. A short window is one slot that ends at `end`.
    // A longer window still drops a tail shorter than one full slot.
    for (let minutes = start; minutes + duration <= end; minutes += duration) {
      const hour = Math.floor(minutes / 60);
      const minute = minutes % 60;
      slots.push(buildSlotKey(date, hour, minute));
    }
  }

  return slots;
}

/**
 * Build ordered slot keys, including ones the organizer added later.
 *
 * Every reader of an event (answer grid, results, confirm, calendar) calls
 * this. Rows from before slot edits have null `addedSlots` / `removedSlots`
 * and keep the original keys.
 *
 * @param config - Event row or in-memory create payload.
 * @returns Candidates in organizer wall-clock order.
 * @example
 * ```ts
 * generateSlotKeys(event);
 * ```
 */
export function generateSlotKeys(config: EventSlotConfig): string[] {
  const base = generateBaseSlotKeys(config);
  const removed = new Set(parseRemovedSlots(config.removedSlots));
  const added = parseAddedSlots(config.addedSlots);
  // Null edit columns take the original path with no extra allocations of keys.
  if (removed.size === 0 && added.length === 0) return base;

  const seen = new Set<string>();
  const merged: string[] = [];
  for (const key of base) {
    if (removed.has(key) || seen.has(key)) continue;
    seen.add(key);
    merged.push(key);
  }
  for (const item of added) {
    // A removed key stays hidden even if it is also listed as added.
    if (removed.has(item.slotKey) || seen.has(item.slotKey)) continue;
    seen.add(item.slotKey);
    merged.push(item.slotKey);
  }
  merged.sort(compareSlotKeys);
  return merged;
}

/**
 * Resolve calendar days included in the event.
 *
 * A range drops {@link parseExcludedDays}. Specific days ignore that column.
 * Bad exclusion text is ignored so the range still renders.
 *
 * @param config - Range or specific-days event.
 * @returns Local midnights for each candidate day, earliest first.
 * @example getEventDays(config)
 */
export function getEventDays(config: EventSlotConfig): Date[] {
  if (config.dateMode === "specific" && config.specificDays) {
    const parsed = JSON.parse(config.specificDays) as string[];
    return parsed
      .map((d) => startOfDay(parseISO(d)))
      .sort((a, b) => a.getTime() - b.getTime());
  }

  if (config.rangeStart && config.rangeEnd) {
    const excluded = new Set(parseExcludedDays(config.excludedDays));
    return eachDayOfInterval({
      start: parseISO(config.rangeStart),
      end: parseISO(config.rangeEnd),
    }).filter((day) => !excluded.has(format(day, "yyyy-MM-dd")));
  }

  return [];
}

export type CreateSlotError = "dates_required" | "window_too_short" | "times_passed";

/**
 * UTC end of one organizer slot.
 *
 * {@link createSlotFailure} uses this to see whether every candidate has
 * already ended. An unreadable zone or key returns null so the caller can
 * still allow the event.
 *
 * @param slotKey - Organizer key (`YYYY-MM-DDTHH` or `YYYY-MM-DDTHH:mm`).
 * @param timeZone - IANA zone the key was written in.
 * @param durationMinutes - Fitted slot length.
 * @returns Exclusive end, or null when the instant cannot be resolved.
 */
function slotEndUtc(
  slotKey: string,
  timeZone: string,
  durationMinutes: number,
): Date | null {
  const { date, hour, minute } = parseSlotKey(slotKey);
  if (!isCalendarDay(date) || hour < 0 || hour > 23 || minute > 59) {
    return null;
  }
  // A negative minute only appears together with a negative hour, which already returned.
  /* v8 ignore next */
  if (minute < 0) return null;
  try {
    const start = fromZonedTime(
      `${date}T${pad2(hour)}:${pad2(minute)}:00`,
      timeZone,
    );
    if (Number.isNaN(start.getTime())) return null;
    return new Date(start.getTime() + durationMinutes * 60_000);
    // fromZonedTime returns an invalid Date for a bad zone; it does not throw.
    /* v8 ignore start */
  } catch {
    return null;
  }
  /* v8 ignore stop */
}

/**
 * True when at least one candidate has not ended yet.
 *
 * {@link createSlotFailure} calls this. Slots that already ended stay in the
 * grid when a later one is still open; this only answers "is anything left".
 * A key that cannot be placed in the zone counts as open so a bad zone does
 * not block creation.
 *
 * @param config - Event row. Duration comes from {@link resolveSlotDuration}.
 * @param keys - Candidates from {@link generateSlotKeys}.
 * @param now - Instant compared with each slot end.
 * @returns Whether an answerable slot remains.
 */
function durationForSlot(config: EventSlotConfig, slotKey: string): number {
  if (config.dateMode !== "fixed") return resolveSlotDuration(config);
  const block = parseFixedBlocks(config.specificDatetimes).find((item) => item.slotKey === slotKey);
  if (!block) return resolveSlotDuration(config);
  return fixedBlockDuration(block);
}

function hasOpenSlot(config: EventSlotConfig, keys: string[], now: Date): boolean {
  for (const key of keys) {
    const end = slotEndUtc(key, config.organizerTimezone, durationForSlot(config, key));
    if (!end || end.getTime() > now.getTime()) return true;
  }
  return false;
}

/**
 * Why generation produced no keys.
 *
 * `POST /api/events` calls this only after {@link generateSlotKeys} is empty.
 * Missing days stay {@link CreateSlotError} `dates_required`. A window that
 * is shorter than the chosen length is `window_too_short` — the clamp in
 * {@link resolveSlotDuration} normally emits a slot before this runs.
 *
 * @param config - Create payload.
 * @returns The error code to show.
 */
export function emptyCandidateReason(config: EventSlotConfig): Exclude<CreateSlotError, "times_passed"> {
  if (config.dateMode === "datetimes" || config.dateMode === "fixed") return "dates_required";
  let days: Date[] = [];
  try {
    days = getEventDays(config);
  } catch {
    return "dates_required";
  }
  if (days.length === 0) return "dates_required";
  const { start, end } = resolveTimeWindow(config);
  const requested = isSlotDuration(config.slotDurationMinutes)
    ? config.slotDurationMinutes
    : chosenSlotDuration(config);
  // Days were chosen, but the window cannot hold the slot the visitor picked.
  if (end > start && end - start < requested) return "window_too_short";
  return "dates_required";
}

/**
 * Block creation when there is nothing left to answer.
 *
 * The create form and `POST /api/events` call this after the title and the
 * time order are valid. A short window is not an error: {@link resolveSlotDuration}
 * clamps it to one slot. Past slots on today are not removed when a later
 * slot is still open. Creation fails with `times_passed` only when every
 * generated slot has already ended.
 *
 * @param config - Create payload. Duration may still be the unfitted choice.
 * @param now - Clock used for "already ended".
 * @returns A stable error code, or null when the event can be saved.
 * @example
 * ```ts
 * createSlotFailure(config, new Date("2026-10-28T09:28:00.000Z"));
 * ```
 */
export function createSlotFailure(
  config: EventSlotConfig,
  now = new Date(),
): CreateSlotError | null {
  if (
    config.dateMode === "range" &&
    config.rangeStart &&
    config.rangeEnd &&
    config.rangeStart > config.rangeEnd
  ) {
    return "dates_required";
  }

  let keys: string[];
  try {
    keys = generateSlotKeys(config);
  } catch {
    return "dates_required";
  }

  if (keys.length === 0) return emptyCandidateReason(config);
  // Every candidate has ended. A mix of past and open slots still saves.
  if (!hasOpenSlot(config, keys, now)) return "times_passed";
  return null;
}

export type DisplaySlot = {
  slotKey: string;
  organizerLabel: string;
  viewerLabel: string;
  viewerDate: string;
  viewerTime: string;
};

/**
 * Wall-clock label for one organizer slot in the viewer's display zone.
 *
 * Exists so Best times follows the "Show times in" control. The heatmap
 * already remaps via {@link getDisplaySlots}; this applies the same instant
 * to the ranked list, which otherwise keeps {@link computeOverlap}'s
 * organizer-zone label.
 *
 * Called when the results page renders each best slot, including after the
 * viewer changes timezone.
 *
 * @param slotKey - Organizer key (`YYYY-MM-DDTHH` or `YYYY-MM-DDTHH:mm`).
 * @param organizerTimezone - Zone the key was written in.
 * @param viewerTimezone - Selected display zone.
 * @returns `yyyy-MM-dd HH:mm (Zone)` in the viewer zone.
 * @example
 * ```ts
 * formatSlotInTimezone("2026-10-28T17:00", "America/New_York", "Asia/Tokyo");
 * ```
 */
export function formatSlotInTimezone(
  slotKey: string,
  organizerTimezone: string,
  viewerTimezone: string,
): string {
  const [slot] = getDisplaySlots([slotKey], organizerTimezone, viewerTimezone);
  return `${slot.viewerDate} ${slot.viewerTime} (${viewerTimezone})`;
}

/**
 * Label one ranked slot with the same clock the heatmap is already showing.
 *
 * The results page calls this for each Best times row. Reading
 * {@link DisplaySlot} from the heatmap's list keeps the two views on one
 * zone; a missing row falls back to {@link formatSlotInTimezone}.
 *
 * @param displaySlots - Viewer-mapped slots for the selected zone.
 * @param slotKey - Organizer key of the ranked row.
 * @param organizerTimezone - Zone the key was written in.
 * @param viewerTimezone - Zone chosen in "Show times in".
 * @returns `yyyy-MM-dd HH:mm (Zone)` in the viewer zone.
 * @example
 * ```ts
 * bestTimeLabel(slots, "2026-10-28T17:00", "America/New_York", "Asia/Tokyo");
 * ```
 */
export function bestTimeLabel(
  displaySlots: readonly DisplaySlot[],
  slotKey: string,
  organizerTimezone: string,
  viewerTimezone: string,
): string {
  const display = displaySlots.find((slot) => slot.slotKey === slotKey);
  if (display) return `${display.viewerDate} ${display.viewerTime} (${viewerTimezone})`;
  return formatSlotInTimezone(slotKey, organizerTimezone, viewerTimezone);
}

/**
 * Map organizer slots to viewer-local labels for the grid UI.
 *
 * @param slotKeys - Organizer keys.
 * @param organizerTimezone - Event TZ.
 * @param viewerTimezone - Browser / selected TZ.
 * @example getDisplaySlots(keys, "Asia/Tokyo", "America/New_York")
 */
export function getDisplaySlots(
  slotKeys: string[],
  organizerTimezone: string,
  viewerTimezone: string,
): DisplaySlot[] {
  return slotKeys.map((slotKey) => {
    const { date, hour, minute } = parseSlotKey(slotKey);
    const utcDate = fromZonedTime(
      `${date}T${pad2(hour)}:${pad2(minute)}:00`,
      organizerTimezone,
    );
    const viewerDate = toZonedTime(utcDate, viewerTimezone);
    const clock = `${pad2(hour)}:${pad2(minute)}`;

    return {
      slotKey,
      organizerLabel: `${date} ${clock}`,
      viewerLabel: format(viewerDate, "M/d HH:mm"),
      viewerDate: format(viewerDate, "yyyy-MM-dd"),
      viewerTime: format(viewerDate, "HH:mm"),
    };
  });
}

/**
 * Group display slots by viewer-local date for grid rows.
 *
 * @param slots - {@link getDisplaySlots} output.
 * @example groupSlotsByViewerDate(slots)
 */
export function groupSlotsByViewerDate(
  slots: DisplaySlot[],
): Map<string, DisplaySlot[]> {
  const groups = new Map<string, DisplaySlot[]>();
  for (const slot of slots) {
    const existing = groups.get(slot.viewerDate) ?? [];
    existing.push(slot);
    groups.set(slot.viewerDate, existing);
  }
  return groups;
}

export type ViewerSlotGrid = {
  days: string[];
  times: string[];
  at: (day: string, time: string) => DisplaySlot | undefined;
};

/**
 * Pivot slots into a days (columns) × times (rows) matrix in viewer TZ.
 *
 * Used by the answer grid and the results heatmap so 375px can scroll
 * horizontally with a sticky time column.
 *
 * @param slots - {@link getDisplaySlots} output.
 */
export function buildViewerSlotGrid(slots: readonly DisplaySlot[]): ViewerSlotGrid {
  const daySet = new Set<string>();
  const timeSet = new Set<string>();
  const cells = new Map<string, DisplaySlot>();

  for (const slot of slots) {
    daySet.add(slot.viewerDate);
    timeSet.add(slot.viewerTime);
    cells.set(`${slot.viewerDate}|${slot.viewerTime}`, slot);
  }

  const days = [...daySet].sort();
  const times = [...timeSet].sort();

  return {
    days,
    times,
    at: (day, time) => cells.get(`${day}|${time}`),
  };
}

/**
 * `yyyy-MM-dd` for an instant in an IANA zone.
 *
 * The create form calls this for "today". Formatting through the zone
 * string avoids a UTC date-only parse that shows yesterday in US timezones.
 *
 * @param timeZone - Zone whose calendar day is wanted.
 * @param now - Instant to place. Defaults to the current time.
 * @returns The calendar day in that zone.
 * @example
 * ```ts
 * calendarDateInTimeZone("America/Indianapolis", new Date("2026-10-25T16:00:00Z"));
 * ```
 */
export function calendarDateInTimeZone(timeZone: string, now = new Date()): string {
  try {
    return formatInTimeZone(now, timeZone, "yyyy-MM-dd");
  } catch {
    return formatInTimeZone(now, "UTC", "yyyy-MM-dd");
  }
}

/**
 * Add calendar days to a `yyyy-MM-dd` string.
 *
 * Specific-day chips and {@link getDefaultDateRange} call this. The math
 * stays on the UTC calendar so a negative browser offset cannot rewind the day.
 *
 * @param isoDate - `yyyy-MM-dd`.
 * @param days - Whole days to add. Negative values move backward.
 * @returns The shifted `yyyy-MM-dd`, or `isoDate` when it is not a date.
 * @example
 * ```ts
 * addCalendarDays("2026-10-25", 6);
 * ```
 */
export function addCalendarDays(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days),
  );
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Inclusive run of calendar days starting at `startIso`.
 *
 * The create form's specific-day list calls this.
 *
 * @param startIso - First day, `yyyy-MM-dd`.
 * @param count - How many days to return. Non-positive counts return none.
 * @returns One `yyyy-MM-dd` per day, in order.
 * @example
 * ```ts
 * listCalendarDays("2026-10-25", 14);
 * ```
 */
export function listCalendarDays(startIso: string, count: number): string[] {
  if (count <= 0) return [];
  const days: string[] = [];
  for (let index = 0; index < count; index++) {
    days.push(addCalendarDays(startIso, index));
  }
  return days;
}

/**
 * Days shown for "pick specific dates", never starting before today.
 *
 * {@link CreateEventForm} calls this in specific-day mode. A range start
 * the visitor moved into the future is kept; a start already in the past
 * is replaced with today in `timeZone`.
 *
 * @param timeZone - Organizer zone, normally the visitor's browser zone.
 * @param rangeStart - Current range-mode start, `yyyy-MM-dd`.
 * @param count - How many chips to offer.
 * @param now - Clock used for "today".
 * @returns Upcoming `yyyy-MM-dd` values.
 * @example
 * ```ts
 * specificDayChoices("America/Indianapolis", "2026-10-24", 14, new Date("2026-10-25T16:00:00Z"));
 * ```
 */
export function specificDayChoices(
  timeZone: string,
  rangeStart: string,
  count = 14,
  now = new Date(),
): string[] {
  const today = calendarDateInTimeZone(timeZone, now);
  // A past anchor (including a stale default) must not offer yesterday.
  const start = rangeStart >= today ? rangeStart : today;
  return listCalendarDays(start, count);
}

/**
 * Days the edit form can offer when an event already picked specific dates.
 *
 * Create-from-template keeps only the template days. Edit must also offer
 * the upcoming window, or a new day cannot be added. Days already chosen
 * stay listed even when they sit outside that window.
 *
 * @param windowDays - Upcoming chips from {@link specificDayChoices}.
 * @param pinned - Days stored on the event.
 * @param selected - Days currently checked, including ones just added.
 * @param today - `yyyy-MM-dd` in the organizer zone.
 * @returns Sorted unique `yyyy-MM-dd` values.
 * @example
 * ```ts
 * editSpecificDayChoices(["2026-11-01"], ["2026-12-24"], ["2026-12-24"], "2026-11-01");
 * ```
 */
export function editSpecificDayChoices(
  windowDays: string[],
  pinned: string[],
  selected: string[],
  today: string,
): string[] {
  // A past saved day stays only while it is still checked.
  const keptPinned = pinned.filter((day) => day >= today || selected.includes(day));
  return [...new Set([...windowDays, ...keptPinned, ...selected])].sort();
}

/**
 * Default candidate range: today through 6 days ahead in organizer TZ.
 *
 * @param timezone - IANA zone.
 * @param now - Clock used for "today".
 * @example getDefaultDateRange("Asia/Tokyo")
 */
export function getDefaultDateRange(timezone: string, now = new Date()): {
  start: string;
  end: string;
} {
  const start = calendarDateInTimeZone(timezone, now);
  return { start, end: addCalendarDays(start, 6) };
}

/**
 * First day for a blank create form, so the default clock has not started.
 *
 * {@link CreateEventForm} uses this for the schedule range and the one
 * attendance block. Both default to 09:00. After that minute, today's block
 * is already underway and the preview reports the day as finished once it
 * ends. Tomorrow still has the whole window ahead. The date picker keeps
 * the real today from {@link getDefaultDateRange}.
 *
 * @param timeZone - Organizer zone the clock is written in.
 * @param now - Instant compared with today's start.
 * @param startMinutes - Default window start, minutes from midnight.
 * @returns `yyyy-MM-dd` in `timeZone`. Today when the start is still ahead.
 * @example
 * ```ts
 * defaultCreateDate("Asia/Tokyo", new Date("2026-11-15T00:00:00.000Z"), 9 * 60);
 * ```
 */
export function defaultCreateDate(
  timeZone: string,
  now: Date,
  startMinutes: number,
): string {
  const today = calendarDateInTimeZone(timeZone, now);
  const start = zonedClock(today, timeZone, startMinutes);
  // A start that is now, or earlier, is no longer a future default.
  if (!start || now.getTime() >= start.getTime()) return addCalendarDays(today, 1);
  return today;
}

function zonedClock(day: string, timeZone: string, startMinutes: number): Date | null {
  const minutes = Number.isFinite(startMinutes) ? Math.max(0, Math.round(startMinutes)) : 9 * 60;
  const clock = `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
  try {
    const start = fromZonedTime(`${day}T${clock}:00`, timeZone);
    if (Number.isNaN(start.getTime())) return null;
    return start;
    // fromZonedTime returns an invalid Date for a bad zone; it does not throw.
    /* v8 ignore start */
  } catch {
    return null;
  }
  /* v8 ignore stop */
}

/** Common timezone options for selectors. @example TIMEZONE_OPTIONS */
export const TIMEZONE_OPTIONS = [
  { value: "Asia/Tokyo", label: "Asia/Tokyo (JST)" },
  { value: "Asia/Seoul", label: "Asia/Seoul (KST)" },
  { value: "Asia/Shanghai", label: "Asia/Shanghai (CST)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (SGT)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "Europe/Paris", label: "Europe/Paris (CET)" },
  { value: "Europe/Berlin", label: "Europe/Berlin (CET)" },
  { value: "America/New_York", label: "America/New_York (ET)" },
  { value: "America/Chicago", label: "America/Chicago (CT)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PT)" },
  { value: "America/Sao_Paulo", label: "America/Sao_Paulo (BRT)" },
  { value: "Australia/Sydney", label: "Australia/Sydney (AEST)" },
  { value: "Pacific/Auckland", label: "Pacific/Auckland (NZST)" },
  { value: "UTC", label: "UTC" },
];

/**
 * City plus a short offset name, such as `東京 (JST)` or `New York (ET)`.
 *
 * {@link timezoneSelectOptions} and the answer-grid legend call this so a
 * demo does not show a raw IANA id. Unknown zones stay as the id.
 *
 * @param timeZone - IANA zone.
 * @param locale - Language for the city name.
 * @returns A label a person can read.
 * @example
 * ```ts
 * timezoneOptionLabel("Asia/Tokyo", "ja");
 * ```
 */
export function timezoneOptionLabel(timeZone: string, locale: Locale): string {
  const preset = TIMEZONE_OPTIONS.find((option) => option.value === timeZone);
  const abbrev = preset ? /\(([^)]+)\)$/.exec(preset.label)?.[1] : undefined;
  const city = labelForZone(timeZone, locale);
  if (abbrev && city !== timeZone) return `${city} (${abbrev})`;
  // Every preset that carries an abbreviation is a catalog city, so the name is not the zone id.
  /* v8 ignore next */
  if (abbrev) return `${city} (${abbrev})`;
  return city;
}

/**
 * Dropdown options, inserting the viewer's zone when it is not in the list.
 *
 * @param extra - Browser, organizer, or counterpart zones that must remain selectable.
 * @param locale - City names. Defaults to English.
 */
export function timezoneSelectOptions(
  extra?: string | null | Array<string | null | undefined>,
  locale: Locale = "en",
) {
  const options = TIMEZONE_OPTIONS.map((option) => ({
    value: option.value,
    label: timezoneOptionLabel(option.value, locale),
  }));
  const extras = (Array.isArray(extra) ? extra : [extra]).filter(
    (zone): zone is string => Boolean(zone),
  );
  // Pair-page deep links name zones that are not in the short preset list.
  for (const zone of extras) {
    if (!options.some((option) => option.value === zone)) {
      options.unshift({ value: zone, label: timezoneOptionLabel(zone, locale) });
    }
  }
  return options;
}

/** Detect browser timezone with Asia/Tokyo fallback. @example detectTimezone() */
export function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Tokyo";
  } catch {
    return "Asia/Tokyo";
  }
}

/**
 * Clock labels every 30 minutes, including `24:00` when requested.
 *
 * @param includeEndOfDay - When true, append 1440 (24:00) for window end.
 */
export function listHalfHourMinutes(includeEndOfDay = false): number[] {
  const out: number[] = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += 30) {
    out.push(minutes);
  }
  if (includeEndOfDay) {
    out.push(24 * 60);
  }
  return out;
}

/**
 * Format minutes-from-midnight as `HH:mm` (`24:00` for 1440).
 *
 * @param minutes - 0–1440.
 */
export function formatClockMinutes(minutes: number): string {
  if (minutes >= 24 * 60) return "24:00";
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${pad2(hour)}:${pad2(minute)}`;
}

/**
 * `10:00–12:00` for a slot that starts at `start` and lasts `durationMinutes`.
 *
 * Answer grids, the heatmap, and the create preview call this. A start-only
 * label hid a two-hour block behind `10:00`.
 *
 * @param start - `HH:mm` wall clock.
 * @param durationMinutes - Length of the block. Non-positive values return `start`.
 * @returns The range, or `start` when the clock cannot be parsed.
 * @example
 * ```ts
 * formatClockRange("10:00", 120);
 * ```
 */
export function formatClockRange(start: string, durationMinutes: number): string {
  if (!(durationMinutes > 0)) return start;
  const match = /^(\d{1,2}):(\d{2})$/.exec(start);
  if (!match) return start;
  const startMinutes = Number(match[1]) * 60 + Number(match[2]);
  return `${pad2(Number(match[1]))}:${match[2]}–${formatClockMinutes(startMinutes + durationMinutes)}`;
}

export type AvailabilityInput = {
  displayName: string;
  answers?: SlotAnswers;
  slots?: string[];
  /** Last submit time. Compared with {@link AddedSlotRecord.addedAt} for unanswered cells. */
  createdAt?: string;
};

/**
 * Recommended time without attendee names.
 *
 * The public highlights route returns this. {@link toPublicBestSlot} builds
 * it from {@link SlotOverlap} so the answer page can rank times without
 * listing who is free. `everyoneYes` is separate from `everyoneCanAttend`
 * so a maybe-only slot is not labeled as everyone being free.
 */
export type PublicBestSlot = {
  slotKey: string;
  score: number;
  yesCount: number;
  maybeCount: number;
  everyoneCanAttend: boolean;
  everyoneYes: boolean;
  /** Respondents, including no and unanswered. Older payloads omit it. */
  responseCount?: number;
};

export type SlotOverlap = {
  slotKey: string;
  score: number;
  count: number;
  yesCount: number;
  maybeCount: number;
  noCount: number;
  /** People who answered before this slot existed and have not updated. */
  unansweredCount: number;
  yesNames: string[];
  maybeNames: string[];
  noNames: string[];
  unansweredNames: string[];
  names: string[];
  everyoneCanAttend: boolean;
  everyoneYes: boolean;
  organizerLabel: string;
};

function answersOf(response: AvailabilityInput): SlotAnswers {
  if (response.answers) return response.answers;
  if (response.slots) {
    const answers: SlotAnswers = {};
    for (const key of response.slots) {
      answers[key] = "yes";
    }
    return answers;
  }
  return {};
}

/**
 * Aggregate yes=1 / maybe=0.5 scores per slot for ranking and the heatmap.
 *
 * A slot added after someone answered does not count them as 不可.
 * {@link loadEventResult} passes `addedAtBySlot` for that. An explicit
 * `"unanswered"` mark also stays out of the no count and out of the score.
 * Callers that omit `addedAtBySlot` keep the original rule: a missing answer is 不可.
 *
 * @param slotKeys - Event slots.
 * @param responses - Invitees with answers or legacy `slots` arrays.
 * @param organizerTimezone - For labels.
 * @param addedAtBySlot - When each post-create slot appeared.
 * @param options - `countMaybe: false` scores ○ only. たぶん names stay on the row.
 * @example computeOverlap(keys, responses, tz)
 */
export function computeOverlap(
  slotKeys: string[],
  responses: AvailabilityInput[],
  organizerTimezone: string,
  addedAtBySlot?: Record<string, string>,
  options?: { countMaybe?: boolean },
): SlotOverlap[] {
  // Off means a date is ranked from 行ける alone. △ is still listed.
  const countMaybe = options?.countMaybe !== false;
  return slotKeys.map((slotKey) => {
    const yesNames: string[] = [];
    const maybeNames: string[] = [];
    const noNames: string[] = [];
    const unansweredNames: string[] = [];

    for (const response of responses) {
      const answers = answersOf(response);
      // Legacy `T17` still counts on a minute key for the same hour.
      const state = answerStateAt(answers, slotKey);
      if (state === "yes") {
        yesNames.push(response.displayName);
      } else if (state === "maybe") {
        maybeNames.push(response.displayName);
      } else if (state === "unanswered") {
        // Touched the grid but left this cell grey. Not a 不可.
        unansweredNames.push(response.displayName);
      } else if (
        isUnansweredAddedSlot(slotKey, answers, response.createdAt, addedAtBySlot)
      ) {
        // They never saw this time. Leave it out of the no count.
        unansweredNames.push(response.displayName);
      } else {
        // Explicit 不可, or a legacy blank on a slot they could have marked.
        noNames.push(response.displayName);
      }
    }

    const yesCount = yesNames.length;
    const maybeCount = maybeNames.length;
    const noCount = noNames.length;
    const unansweredCount = unansweredNames.length;
    // たぶん stays visible as △, but it does not raise the score or the amber fill.
    const score = yesCount * YES_SCORE + (countMaybe ? maybeCount * MAYBE_SCORE : 0);
    const { date, hour, minute } = parseSlotKey(slotKey);
    const responseCount = responses.length;
    const everyoneYes = responseCount > 0 && yesCount === responseCount;

    return {
      slotKey,
      score,
      count: score,
      yesCount,
      maybeCount,
      noCount,
      unansweredCount,
      yesNames,
      maybeNames,
      noNames,
      unansweredNames,
      names: [...yesNames, ...maybeNames],
      everyoneCanAttend: countMaybe
        ? responseCount > 0 && yesCount + maybeCount === responseCount
        : everyoneYes,
      everyoneYes,
      organizerLabel: `${date} ${pad2(hour)}:${pad2(minute)} (${organizerTimezone})`,
    };
  });
}

/**
 * Return top slots by weighted score (yes=1, maybe=0.5).
 *
 * @param overlaps - {@link computeOverlap} rows.
 * @param limit - Max highlights.
 * @example getBestSlots(overlaps, 5)
 */
export function getBestSlots(
  overlaps: SlotOverlap[],
  limit = 5,
): SlotOverlap[] {
  return [...overlaps]
    .filter((slot) => slot.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.yesCount - a.yesCount ||
        a.slotKey.localeCompare(b.slotKey),
    )
    .slice(0, limit);
}

/**
 * True when the top two windows share a score and a yes count.
 *
 * {@link RecommendationCard} calls this so a tie does not promote one slot
 * into the primary confirm button. Slot-key order is not a reason to pick a winner.
 *
 * @param windows - Ranked windows, highest score first.
 * @returns False when the list is empty or the top score is unique.
 * @example
 * ```ts
 * bestWindowsAreTied([{ score: 1, yesCount: 1 }, { score: 1, yesCount: 1 }]);
 * ```
 */
export function bestWindowsAreTied(
  windows: readonly { score: number; yesCount: number }[],
): boolean {
  const lead = windows[0];
  const next = windows[1];
  // One row, or none, is not a tie.
  if (!lead || !next) return false;
  return lead.score === next.score && lead.yesCount === next.yesCount;
}

/** One recommended block. {@link spanMinutes} is the merged length, not a summed score. */
export type RankedWindow = SlotOverlap & { spanMinutes: number };

/**
 * Collapse consecutive slots that the same people answered the same way.
 *
 * {@link ResultsPageClient} and {@link ResultsOverview} call this so
 * 10:00–11:00 and 11:00–12:00 with the same names become one 10:00–12:00
 * row, so the recommendation card does not list the same people twice.
 * A different score or a different roster stays its own row. Confirm still
 * stores the first slot key.
 *
 * @param slots - Ranked rows, usually {@link getBestSlots}.
 * @param durationMinutes - Length of one unmerged slot.
 * @returns Windows ranked by score, then yes count, then longer span.
 * @example
 * ```ts
 * mergeConsecutiveBestSlots(bestSlots, 60);
 * ```
 */
export function mergeConsecutiveBestSlots(
  slots: Array<SlotOverlap & { spanMinutes?: number }>,
  durationMinutes: number,
): RankedWindow[] {
  const duration =
    Number.isFinite(durationMinutes) && durationMinutes > 0 ? durationMinutes : 60;
  const ordered = [...slots].sort(
    (a, b) => wallMinutes(a.slotKey) - wallMinutes(b.slotKey) || a.slotKey.localeCompare(b.slotKey),
  );
  const groups: RankedWindow[] = [];

  for (const slot of ordered) {
    const span = slot.spanMinutes && slot.spanMinutes > 0 ? slot.spanMinutes : duration;
    const prev = groups.at(-1);
    const prevStart = prev ? wallMinutes(prev.slotKey) : Number.NaN;
    const start = wallMinutes(slot.slotKey);
    // Touching the previous window, with the same people and the same score.
    if (
      prev &&
      Number.isFinite(prevStart) &&
      Number.isFinite(start) &&
      start === prevStart + prev.spanMinutes &&
      sameAttendance(prev, slot)
    ) {
      prev.spanMinutes += span;
      continue;
    }
    groups.push({ ...slot, spanMinutes: span });
  }

  return groups.sort(
    (a, b) =>
      b.score - a.score ||
      b.yesCount - a.yesCount ||
      b.spanMinutes - a.spanMinutes ||
      a.slotKey.localeCompare(b.slotKey),
  );
}

/**
 * Minutes to show for a confirmed start key.
 *
 * Confirm stores the first slot. {@link ConfirmedSchedule} and the
 * highlights payload use this so two touching hours read as one block
 * on the banner, the paste, and the calendar. A key that is not the
 * start of a window stays one slot long.
 *
 * @param slots - Ranked rows, or windows that already have `spanMinutes`.
 * @param durationMinutes - Length of one unmerged slot.
 * @param confirmedSlot - Stored start key, or null when nothing is confirmed.
 * @returns The merged span when `confirmedSlot` starts a window, otherwise one slot.
 * @example
 * ```ts
 * confirmedWindowSpan(bestSlots, 60, "2026-11-24T10:00");
 * ```
 */
export function confirmedWindowSpan(
  slots: Array<SlotOverlap & { spanMinutes?: number }>,
  durationMinutes: number,
  confirmedSlot: string | null,
): number {
  const fallback =
    Number.isFinite(durationMinutes) && durationMinutes > 0 ? durationMinutes : 60;
  if (!confirmedSlot) return fallback;
  const match = mergeConsecutiveBestSlots(slots, fallback).find(
    (window) => window.slotKey === confirmedSlot,
  );
  return match && match.spanMinutes > 0 ? match.spanMinutes : fallback;
}

/** Wall-clock minutes of a slot key, so 23:00 and the next 00:00 can join. */
function wallMinutes(slotKey: string): number {
  const parsed = parseSlotKey(slotKey);
  if (!parsed.date || Number.isNaN(parsed.hour) || Number.isNaN(parsed.minute)) return Number.NaN;
  const [year, month, day] = parsed.date.split("-").map(Number);
  if (!year || !month || !day) return Number.NaN;
  return Date.UTC(year, month - 1, day, parsed.hour, parsed.minute) / 60_000;
}

/** Same score and the same names, in the order {@link computeOverlap} wrote them. */
function sameAttendance(a: SlotOverlap, b: SlotOverlap): boolean {
  if (a.score !== b.score) return false;
  return (
    sameNames(a.yesNames, b.yesNames) &&
    sameNames(a.maybeNames, b.maybeNames) &&
    sameNames(a.noNames, b.noNames) &&
    sameNames(a.unansweredNames, b.unansweredNames)
  );
}

function sameNames(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false;
  }
  return true;
}

/**
 * Heatmap color intensity from 0–1 score ratio.
 *
 * Light mode keeps the pastel mint steps. Dark mode uses the same steps in
 * deep emerald so a mid score does not flash as a pale square.
 * {@link heatmapFillClass} and {@link ResultsHeatmap} call this.
 *
 * @param count - Weighted score (yes + 0.5×maybe).
 * @param maxCount - Highest score in the grid.
 * @returns Tailwind fill and text classes for one cell.
 * @example heatmapClass(3, 5)
 */
export function heatmapClass(count: number, maxCount: number): string {
  if (count <= 0 || maxCount <= 0) {
    return "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400";
  }

  const ratio = count / maxCount;
  // Light keeps the pastel scale. Dark steps down from emerald-600 so a mid
  // score does not sit as a pale mint square on the dark page.
  if (ratio >= 0.8) return "bg-emerald-600 text-white";
  if (ratio >= 0.6) return "bg-emerald-500 text-white dark:bg-emerald-800 dark:text-white";
  if (ratio >= 0.4) return "bg-emerald-400 text-emerald-950 dark:bg-emerald-900/80 dark:text-emerald-50";
  if (ratio >= 0.2) return "bg-emerald-200 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-50";
  return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-50";
}

/**
 * Card fill for one recommended time.
 *
 * Best-time rows on the results page and the answer page call this.
 * All-yes is the brand green. A full row that still includes たぶん stays
 * amber, so a weaker option does not look like the strongest one.
 *
 * @param slot - Attendance flags from {@link computeOverlap}.
 * @param confirmed - True on the row the organizer already confirmed.
 * @returns Tailwind classes for the card surface.
 * @example
 * ```ts
 * recommendationSurface({ everyoneYes: true, everyoneCanAttend: true });
 * ```
 */
export function recommendationSurface(
  slot: { everyoneYes: boolean; everyoneCanAttend: boolean },
  confirmed = false,
): string {
  if (confirmed) {
    return "border-emerald-500 bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-950/50";
  }
  // Every answer is ○. This is the strongest option.
  if (slot.everyoneYes) {
    return "border-emerald-500 bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-950/40";
  }
  // Nobody said no, but at least one たぶん. Secondary to all-yes.
  if (slot.everyoneCanAttend) {
    return "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30";
  }
  return "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950";
}

/**
 * Heatmap fill, matching {@link recommendationSurface}.
 *
 * {@link ResultsHeatmap} calls this per cell. A たぶん-only full cell is
 * amber even when its score ratio would otherwise paint it green.
 *
 * @param count - Weighted score.
 * @param maxCount - Highest score in the grid.
 * @param slot - Attendance flags. Missing overlap is an empty cell.
 * @returns Tailwind classes for the cell fill.
 * @example
 * ```ts
 * heatmapFillClass(0.5, 1, { everyoneYes: false, everyoneCanAttend: true });
 * ```
 */
export function heatmapFillClass(
  count: number,
  maxCount: number,
  slot: { everyoneYes: boolean; everyoneCanAttend: boolean } | null,
): string {
  // Full only because of maybe. Same amber as the recommendation card.
  if (slot && slot.everyoneCanAttend && !slot.everyoneYes) {
    return "bg-amber-100 text-amber-950 dark:bg-amber-950/50 dark:text-amber-50";
  }
  return heatmapClass(count, maxCount);
}

/**
 * True when the heatmap outline should mark a cell.
 *
 * The caption says the outline is a time everyone answered ○.
 * {@link ResultsHeatmap} calls this. A slot that is full only because of
 * たぶん does not get the outline.
 *
 * @param slot - Attendance flags, or null for an empty cell.
 * @returns Whether to draw the outline.
 * @example
 * ```ts
 * heatmapOutline({ everyoneYes: false });
 * ```
 */
export function heatmapOutline(
  slot: { everyoneYes: boolean } | null,
): boolean {
  return slot?.everyoneYes === true;
}

/**
 * Display a weighted score without trailing `.0`.
 *
 * @param score - yes×1 + maybe×0.5.
 */
export function formatScore(score: number): string {
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

/**
 * Words for a slot everyone marked, distinguishing yes from maybe.
 *
 * Recommended rows and heatmap cells call this. "全員参加可" is only true
 * when every answer is yes. A slot that is full only because of たぶん gets
 * the maybe label instead.
 *
 * @param slot - Flags from {@link computeOverlap}.
 * @param labels - Locale strings for the two full-attendance cases.
 * @returns The label, or null when somebody is absent.
 * @example
 * ```ts
 * overlapAttendanceLabel(slot, { allYes: "全員参加可", includingMaybe: "たぶん含む" });
 * ```
 */
export function overlapAttendanceLabel(
  slot: { everyoneYes: boolean; everyoneCanAttend: boolean },
  labels: { allYes: string; includingMaybe: string },
): string | null {
  if (slot.everyoneYes) return labels.allYes;
  if (slot.everyoneCanAttend) return labels.includingMaybe;
  return null;
}

/**
 * Headcount for a full-attendance label, such as 1人中1人.
 *
 * {@link ResultsOverview} and {@link BestSlotCalendarList} append this to
 * 全員参加可 so one yes out of one answer is not read as a full group.
 * `responseCount` wins when the public payload has it. Otherwise the four
 * counts are the group.
 *
 * @param slot - Ranked overlap, or a public best slot.
 * @returns Yes count (or yes+maybe) over the respondent total, or null when nobody has answered.
 * @example
 * ```ts
 * attendanceTotals({ yesCount: 1, maybeCount: 0, responseCount: 1, everyoneYes: true });
 * ```
 */
export function attendanceTotals(slot: {
  yesCount: number;
  maybeCount: number;
  noCount?: number;
  unansweredCount?: number;
  responseCount?: number;
  everyoneYes: boolean;
}): { count: number; total: number } | null {
  const fromCounts =
    slot.yesCount +
    slot.maybeCount +
    (slot.noCount ?? 0) +
    (slot.unansweredCount ?? 0);
  const total = slot.responseCount ?? fromCounts;
  if (total <= 0) return null;
  return {
    count: slot.everyoneYes ? slot.yesCount : slot.yesCount + slot.maybeCount,
    total,
  };
}

/**
 * Slot keys nobody has marked yet.
 *
 * A slot added after the only answer stays at score 0, so it never appears
 * in {@link getBestSlots}. {@link BestSlotCalendarList} prints these so the
 * unanswered candidate is not silent next to 全員参加可.
 *
 * @param overlaps - Every candidate, including score 0.
 * @returns Keys whose yes, maybe, and no counts are 0 and someone has not answered.
 * @example
 * ```ts
 * untouchedSlotKeys(overlaps);
 * ```
 */
export function untouchedSlotKeys(
  overlaps: readonly {
    slotKey: string;
    yesCount: number;
    maybeCount: number;
    noCount: number;
    unansweredCount: number;
  }[],
): string[] {
  return overlaps
    .filter(
      (slot) =>
        slot.yesCount === 0 &&
        slot.maybeCount === 0 &&
        slot.noCount === 0 &&
        slot.unansweredCount > 0,
    )
    .map((slot) => slot.slotKey);
}

/**
 * Derive NOT NULL hour columns from a minute window for inserts.
 *
 * @param startMinutes - Window start.
 * @param endMinutes - Window end.
 */
export function hoursFromMinuteWindow(
  startMinutes: number,
  endMinutes: number,
): { timeStart: number; timeEnd: number } {
  const timeStart = Math.min(23, Math.max(0, Math.floor(startMinutes / 60)));
  const timeEnd = Math.min(
    24,
    Math.max(timeStart + 1, Math.ceil(endMinutes / 60)),
  );
  return { timeStart, timeEnd };
}
