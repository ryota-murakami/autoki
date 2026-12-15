import { eventAllowsMaybe, parseAvailabilitySlots } from "@/lib/availability";
import { parseFixedBlocks } from "@/lib/fixed-attendance";
import { daysInsideRange } from "@/lib/range-excludes";
import {
  buildSlotKey,
  generateBaseSlotKeys,
  generateSlotKeys,
  isLegacyHourlyEvent,
  parseExcludedDays,
  parseSlotKey,
  resolveSlotDuration,
  resolveTimeWindow,
  type AddedSlotRecord,
  type DateMode,
  type EventSlotConfig,
} from "@/lib/slots";
import type { EventDraft } from "@/lib/event-draft";

export type EventEditPlan = {
  title: string;
  /** True when date mode, days, window, length, or timezone actually change. */
  structural: boolean;
  /** Columns to write. Ignored by the route when {@link EventEditPlan.structural} is false. */
  draft: EventDraft;
  /** Set when the confirmed key is not on the replacement grid. */
  confirmedSlot: string | null;
  confirmedCleared: boolean;
  slotKeys: string[];
};

/**
 * Identity of the candidate grid, ignoring title and later add/remove edits.
 *
 * The edit route calls this on the stored row and on the submitted draft.
 * Equal signatures update the title only, so a save that did not touch the
 * dates keeps answers and any candidates added on the results page.
 *
 * @param config - Stored event or {@link EventDraft}.
 * @returns A stable JSON string. Key order inside the grid does not matter.
 * @example
 * ```ts
 * eventSettingsSignature(event);
 * ```
 */
export function eventSettingsSignature(config: EventSlotConfig): string {
  const mode = config.dateMode;
  const keys = [...generateBaseSlotKeys(config)].sort();
  const duration = resolveSlotDuration(config);
  // Datetime and fixed events have no daily window. Range and specific days do.
  const window =
    mode === "datetimes" || mode === "fixed" ? null : resolveTimeWindow(config);
  // Fixed blocks share a start key when only the end clock changes. Keep the encoding.
  const detail =
    mode === "fixed" || mode === "datetimes" ? (config.specificDatetimes ?? null) : null;

  return JSON.stringify({
    zone: config.organizerTimezone,
    mode,
    keys,
    duration,
    window,
    detail,
  });
}

/**
 * Wall-clock identity shared by `T17` and `T17:00`.
 *
 * {@link hiddenAnswerImpact} and {@link planEventEdit} use this so a key
 * format change is not treated as a different time.
 *
 * @param slotKey - Stored or generated candidate key.
 * @returns `YYYY-MM-DDTHH:mm`, or the original text when it is not a clock.
 */
function clockId(slotKey: string): string {
  const { date, hour, minute } = parseSlotKey(slotKey);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return slotKey;
  return buildSlotKey(date, hour, minute);
}

/**
 * Columns the structural save should store, including a legacy hourly grid.
 *
 * The edit route writes this. A pre-migration event stays on `THH` keys when
 * the new window is still whole hours of 60 minutes, so existing answers
 * match without a rewrite. A `:30` start or a different length stores minutes.
 * Post-create adds and removals are cleared; the new settings are the grid.
 *
 * @param current - Row as stored.
 * @param draft - Normalized edit body.
 * @returns The config {@link generateSlotKeys} should read after the save.
 * @example
 * ```ts
 * editedSlotConfig(event, draft);
 * ```
 */
export function editedSlotConfig(current: EventSlotConfig, draft: EventDraft): EventSlotConfig {
  const start = draft.timeStartMinutes ?? draft.timeStart * 60;
  const end = draft.timeEndMinutes ?? draft.timeEnd * 60;
  // Whole hours keep the legacy spelling. :30 or another length cannot.
  const keepLegacy =
    isLegacyHourlyEvent(current) &&
    draft.dateMode !== "datetimes" &&
    draft.dateMode !== "fixed" &&
    draft.slotDurationMinutes === 60 &&
    start % 60 === 0 &&
    end % 60 === 0;

  return {
    organizerTimezone: draft.organizerTimezone,
    dateMode: draft.dateMode,
    rangeStart: draft.rangeStart,
    rangeEnd: draft.rangeEnd,
    specificDays: draft.specificDays,
    specificDatetimes: draft.specificDatetimes,
    timeStart: keepLegacy ? start / 60 : draft.timeStart,
    timeEnd: keepLegacy ? end / 60 : draft.timeEnd,
    slotDurationMinutes: keepLegacy ? null : draft.slotDurationMinutes,
    timeStartMinutes: keepLegacy ? null : draft.timeStartMinutes,
    timeEndMinutes: keepLegacy ? null : draft.timeEndMinutes,
    addedSlots: null,
    removedSlots: null,
    // A range keeps the days the organizer left out. Other modes clear them.
    excludedDays: draft.dateMode === "range" ? draft.excludedDays : null,
  };
}

/**
 * Whether a save changes the candidate grid, and which keys it would show.
 *
 * The edit form and {@link planEventEdit} both call this so the preview, the
 * hide-answers warning, and the write agree. An unchanged legacy event stays
 * non-structural even though the form sends minute fields.
 *
 * @param current - Stored event, including later slot edits.
 * @param draft - Normalized body.
 * @returns `structural` and the keys people would see after the save.
 * @example
 * ```ts
 * previewEditGrid(event, draft);
 * ```
 */
export function previewEditGrid(
  current: EventSlotConfig,
  draft: EventDraft,
): { structural: boolean; slotKeys: string[] } {
  const stored = editedSlotConfig(current, draft);
  const structural = eventSettingsSignature(current) !== eventSettingsSignature(stored);
  return {
    structural,
    slotKeys: structural ? generateSlotKeys(stored) : generateSlotKeys(current),
  };
}

/**
 * Keys one person marked yes, maybe, or no.
 *
 * `GET /api/events/:id/edit` calls this for every availability row. Unanswered
 * is not a mark, so a grey cell does not warn. The JSON is not modified.
 *
 * @param raw - `availabilities.slots`.
 * @returns Slot keys that would disappear from the screen if the grid drops them.
 * @example
 * ```ts
 * markedAnswerKeys('{"2026-11-02T17:00":"yes","2026-11-02T18:00":"unanswered"}');
 * ```
 */
export function markedAnswerKeys(raw: string): string[] {
  const answers = parseAvailabilitySlots(raw);
  return Object.entries(answers)
    .filter((entry) => entry[1] === "yes" || entry[1] === "maybe" || entry[1] === "no")
    .map(([key]) => key);
}

/**
 * How many people and slots would leave the visible grid.
 *
 * The edit form calls this before save. A mark already off the current grid
 * does not count. `T17` and `T17:00` are one slot. Zero means save with no dialog.
 *
 * @param marks - {@link markedAnswerKeys} for each availability row.
 * @param currentKeys - Slots people can see now.
 * @param nextKeys - Slots the save would show.
 * @returns People who lose at least one visible mark, and the distinct slots.
 * @example
 * ```ts
 * hiddenAnswerImpact({ marks: [["2026-11-02T17:00"]], currentKeys: ["2026-11-02T17:00"], nextKeys: [] });
 * ```
 */
export function hiddenAnswerImpact(input: {
  marks: readonly (readonly string[])[];
  currentKeys: readonly string[];
  nextKeys: readonly string[];
}): { people: number; slots: number } {
  const current = new Set(input.currentKeys.map(clockId));
  const next = new Set(input.nextKeys.map(clockId));
  const hidden = new Set<string>();
  let people = 0;
  for (const keys of input.marks) {
    let hit = false;
    for (const key of keys) {
      const id = clockId(key);
      // Already hidden, or still on the next grid, stays out of the warning.
      if (!current.has(id) || next.has(id)) continue;
      hidden.add(id);
      hit = true;
    }
    if (hit) people += 1;
  }
  return { people, slots: hidden.size };
}

/**
 * Marks clocks the new grid introduces, so earlier answers stay unanswered there.
 *
 * The edit route stores the result in `added_slots`. A clock that was already
 * visible, including `T17` and `T17:00`, is not listed. An empty list means
 * the column stays null.
 *
 * @param previousKeys - Slots people can see before the save.
 * @param nextKeys - Slots the save will show.
 * @param nowIso - UTC instant stored on each new record.
 * @returns Records for {@link addedAtForSlots}.
 * @example
 * ```ts
 * slotsAddedByEdit(["2026-11-02T17:00"], ["2026-11-02T17:00", "2026-11-02T18:00"], "2026-12-07T00:00:00.000Z");
 * ```
 */
export function slotsAddedByEdit(
  previousKeys: readonly string[],
  nextKeys: readonly string[],
  nowIso: string,
): AddedSlotRecord[] {
  const previous = new Set(previousKeys.map(clockId));
  return nextKeys
    .filter((key) => !previous.has(clockId(key)))
    .map((slotKey) => ({ slotKey, addedAt: nowIso }));
}

/**
 * Decide what an organizer save writes.
 *
 * Called after {@link readEventDraft} accepts the body. Answers are never a
 * reason to reject the save and are not deleted. A matching grid, including
 * a title change, keeps post-create slot edits. A different grid replaces
 * those edits and drops a confirmation whose clock left the new grid.
 *
 * @param current - Row as stored, including edit columns the signature ignores.
 * @param draft - Normalized body.
 * @param answerCount - Availability rows. The plan does not branch on this.
 * @param confirmedSlot - Organizer confirmation, if any.
 * @returns The write plan. Availability rows stay as stored.
 * @example
 * ```ts
 * planEventEdit({ current, draft, answerCount: 2, confirmedSlot: null });
 * ```
 */
export function planEventEdit(input: {
  current: EventSlotConfig;
  draft: EventDraft;
  answerCount: number;
  confirmedSlot: string | null;
}): { ok: true; plan: EventEditPlan } {
  // Rows stay in `availabilities` no matter how many there are.
  void input.answerCount;
  const preview = previewEditGrid(input.current, input.draft);
  let confirmedSlot = input.confirmedSlot;
  let confirmedCleared = false;
  // The stored spelling can change from T10 to T10:00 without leaving the grid.
  if (preview.structural && confirmedSlot && !preview.slotKeys.includes(confirmedSlot)) {
    const sameClock = preview.slotKeys.find((key) => clockId(key) === clockId(confirmedSlot!));
    if (sameClock) {
      confirmedSlot = sameClock;
    } else {
      confirmedSlot = null;
      confirmedCleared = true;
    }
  }

  return {
    ok: true,
    plan: {
      title: input.draft.title,
      structural: preview.structural,
      draft: input.draft,
      confirmedSlot,
      confirmedCleared,
      slotKeys: preview.slotKeys,
    },
  };
}

export type EventEditView = {
  title: string;
  organizerTimezone: string;
  dateMode: DateMode;
  rangeStart: string | null;
  rangeEnd: string | null;
  specificDays: string[];
  specificDatetimes: string[];
  fixedBlocks: { date: string; startMinutes: number; endMinutes: number }[];
  timeStartMinutes: number | null;
  timeEndMinutes: number | null;
  slotDurationMinutes: number | null;
  answerCount: number;
  /**
   * Keys each person marked yes, maybe, or no.
   * The edit form uses this to warn before a save hides those slots.
   */
  answerMarks: string[][];
  confirmedSlot: string | null;
  /** Live candidates, including ones added or removed after creation. */
  slotKeys: string[];
  /** Stored settings. The form uses this to see whether a save would change the grid. */
  current: EventSlotConfig;
  /** Schedule polls can turn たぶん off. Fixed attendance is always true. */
  allowMaybe: boolean;
  /**
   * Days left out of a range, already inside the stored start and end.
   * Omitted or empty means every day in the range is a candidate.
   */
  excludedDays?: string[];
  /** True when a stored answer already contains たぶん or 未定. */
  hasMaybeAnswer: boolean;
};

type EditSource = EventSlotConfig & {
  title: string;
  confirmedSlot?: string | null;
  allowMaybe?: number | boolean | null;
};

/**
 * Shape the edit form needs, without the organizer key.
 *
 * `GET /api/events/:id/edit` calls this. Datetime events leave the daily
 * window null so switching modes starts from the form default, not midnight.
 *
 * @param event - Stored row.
 * @param answerCount - Availability rows. The form still edits dates and hours.
 * @param hasMaybeAnswer - True when a stored mark is already たぶん. The form confirms before turning it off.
 * @param answerMarks - One list of yes/maybe/no keys per availability row.
 * @returns Fields the create form can reopen.
 * @example
 * ```ts
 * buildEventEditView(event, 0);
 * ```
 */
export function buildEventEditView(
  event: EditSource,
  answerCount: number,
  hasMaybeAnswer = false,
  answerMarks: readonly (readonly string[])[] = [],
): EventEditView {
  const dateMode = isDateMode(event.dateMode) ? event.dateMode : "range";
  const specificDays = parseStringList(event.specificDays);
  const specificDatetimes =
    dateMode === "datetimes" ? parseStringList(event.specificDatetimes) : [];
  const fixedBlocks =
    dateMode === "fixed"
      ? parseFixedBlocks(event.specificDatetimes).map((block) => ({
          date: block.date,
          startMinutes: block.startMinutes,
          endMinutes: block.endMinutes,
        }))
      : [];

  return {
    title: event.title,
    organizerTimezone: event.organizerTimezone,
    dateMode,
    rangeStart: event.rangeStart ?? null,
    rangeEnd: event.rangeEnd ?? null,
    specificDays,
    specificDatetimes,
    fixedBlocks,
    // A datetime event has no daily window. Range and specific days do, including legacy hours.
    timeStartMinutes:
      dateMode === "datetimes" ? null : (event.timeStartMinutes ?? event.timeStart * 60),
    timeEndMinutes:
      dateMode === "datetimes" ? null : (event.timeEndMinutes ?? event.timeEnd * 60),
    slotDurationMinutes: event.slotDurationMinutes ?? null,
    answerCount,
    answerMarks: answerMarks.map((keys) => [...keys]),
    confirmedSlot: event.confirmedSlot ?? null,
    slotKeys: generateSlotKeys(event),
    allowMaybe: eventAllowsMaybe(event.allowMaybe, dateMode),
    hasMaybeAnswer,
    excludedDays:
      dateMode === "range" && event.rangeStart && event.rangeEnd
        ? daysInsideRange(parseExcludedDays(event.excludedDays), event.rangeStart, event.rangeEnd)
        : [],
    current: {
      organizerTimezone: event.organizerTimezone,
      dateMode: event.dateMode,
      rangeStart: event.rangeStart,
      rangeEnd: event.rangeEnd,
      specificDays: event.specificDays,
      specificDatetimes: event.specificDatetimes,
      timeStart: event.timeStart,
      timeEnd: event.timeEnd,
      slotDurationMinutes: event.slotDurationMinutes,
      timeStartMinutes: event.timeStartMinutes,
      timeEndMinutes: event.timeEndMinutes,
      addedSlots: event.addedSlots,
      removedSlots: event.removedSlots,
      excludedDays: event.excludedDays ?? null,
    },
  };
}

function isDateMode(value: string): value is DateMode {
  return value === "range" || value === "specific" || value === "datetimes" || value === "fixed";
}

function parseStringList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}
