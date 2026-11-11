import { eventAllowsMaybe } from "@/lib/availability";
import { parseFixedBlocks } from "@/lib/fixed-attendance";
import {
  generateBaseSlotKeys,
  generateSlotKeys,
  resolveSlotDuration,
  resolveTimeWindow,
  type DateMode,
  type EventSlotConfig,
} from "@/lib/slots";
import type { EventDraft } from "@/lib/event-draft";

/**
 * Why a settings save cannot be applied.
 *
 * `answers_exist` means at least one availability row is stored and the new
 * grid would not be the same candidate list. Title-only saves never produce this.
 */
export type EventEditError = "answers_exist";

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
 * Decide what an organizer save is allowed to write.
 *
 * Called after {@link readEventDraft} accepts the body. Zero answers can
 * replace the whole grid and drop post-create slot edits, because nothing
 * has been answered yet. Any answer row blocks that replacement. A matching
 * grid, including a title change, never deletes answers.
 *
 * @param current - Row as stored, including edit columns the signature ignores.
 * @param draft - Normalized body.
 * @param answerCount - Availability rows for this event. Zero unlocks the grid.
 * @param confirmedSlot - Organizer confirmation, if any.
 * @returns The write plan, or `answers_exist` when the grid would change under answers.
 * @example
 * ```ts
 * planEventEdit({ current, draft, answerCount: 0, confirmedSlot: null });
 * ```
 */
export function planEventEdit(input: {
  current: EventSlotConfig;
  draft: EventDraft;
  answerCount: number;
  confirmedSlot: string | null;
}): { ok: true; plan: EventEditPlan } | { ok: false; error: EventEditError } {
  const structural =
    eventSettingsSignature(input.current) !== eventSettingsSignature(input.draft);

  // Answers are stored against slot keys. A different grid would orphan them.
  if (structural && input.answerCount > 0) {
    return { ok: false, error: "answers_exist" };
  }

  const nextKeys = structural ? generateSlotKeys(input.draft) : generateSlotKeys(input.current);
  let confirmedSlot = input.confirmedSlot;
  let confirmedCleared = false;
  // A replaced grid no longer contains slots that were only added later.
  if (structural && confirmedSlot && !nextKeys.includes(confirmedSlot)) {
    confirmedSlot = null;
    confirmedCleared = true;
  }

  return {
    ok: true,
    plan: {
      title: input.draft.title,
      structural,
      draft: input.draft,
      confirmedSlot,
      confirmedCleared,
      slotKeys: nextKeys,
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
  confirmedSlot: string | null;
  /** Live candidates, including ones added or removed after creation. */
  slotKeys: string[];
  /** Stored settings. The form uses this to see whether a save would change the grid. */
  current: EventSlotConfig;
  /** Schedule polls can turn たぶん off. Fixed attendance is always true. */
  allowMaybe: boolean;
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
 * @param answerCount - Availability rows. Above zero locks the grid, not the maybe switch.
 * @param hasMaybeAnswer - True when a stored mark is already たぶん. The form confirms before turning it off.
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
    confirmedSlot: event.confirmedSlot ?? null,
    slotKeys: generateSlotKeys(event),
    allowMaybe: eventAllowsMaybe(event.allowMaybe, dateMode),
    hasMaybeAnswer,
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
