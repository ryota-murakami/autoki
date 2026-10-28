import { stripAnswerKey } from "@/lib/availability";
import {
  buildSlotKey,
  compareSlotKeys,
  generateBaseSlotKeys,
  generateSlotKeys,
  isCalendarDay,
  isLegacyHourlyEvent,
  parseAddedSlots,
  parseRemovedSlots,
  type AddedSlotRecord,
  type EventSlotConfig,
} from "@/lib/slots";

/** Hard stop so one edit cannot write an unbounded candidate list. */
export const SLOT_TOTAL_CAP = 500;

export type SlotEditError =
  | "invalid_slot"
  | "dates_required"
  | "slot_exists"
  | "not_a_candidate"
  | "confirmed_slot"
  | "last_slot"
  | "too_many";

export type SlotEditPlan = {
  added: AddedSlotRecord[];
  removed: string[];
  /** Keys that became candidates in this edit. Empty on remove. */
  inserted: string[];
};

/**
 * Rewrite one stored answer so a removed slot's yes/maybe is gone.
 *
 * The slots route calls this for every response. Other keys stay. A row
 * that never marked the slot is left byte-for-byte alone, including legacy
 * yes-only arrays.
 *
 * @param raw - `availabilities.slots` JSON.
 * @param slotKey - Candidate being removed.
 * @returns Replacement JSON, or null when the row did not store that key.
 * @example
 * ```ts
 * stripSlotAnswer('{"2026-10-28T18:00":"yes","2026-10-28T19:00":"maybe"}', "2026-10-28T18:00");
 * ```
 */
export function stripSlotAnswer(raw: string, slotKey: string): string | null {
  return stripAnswerKey(raw, slotKey);
}

/**
 * Turn a submitted clock into the key format this event already uses.
 *
 * The organizer form always sends `YYYY-MM-DDTHH:mm`. Legacy hourly events
 * store `YYYY-MM-DDTHH`, which is what existing answers match. `:30` cannot
 * be added to those events.
 *
 * @param config - Event row.
 * @param raw - Client slot key, with or without minutes.
 * @returns Canonical key, or null when the clock is not allowed.
 * @example
 * ```ts
 * canonicalizeSlotKey(legacyEvent, "2026-11-02T19:00");
 * ```
 */
export function canonicalizeSlotKey(
  config: EventSlotConfig,
  raw: string,
): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2})(?::(\d{2}))?$/.exec(raw);
  if (!match) return null;
  const date = match[1];
  const hour = Number(match[2]);
  const minute = match[3] == null ? 0 : Number(match[3]);
  if (!isCalendarDay(date)) return null;
  if (hour < 0 || hour > 23) return null;
  if (minute !== 0 && minute !== 30) return null;
  // Pre-migration grids are whole hours. A :30 start would not match stored answers.
  if (isLegacyHourlyEvent(config)) {
    if (minute !== 0) return null;
    return buildSlotKey(date, hour);
  }
  return buildSlotKey(date, hour, minute);
}

/**
 * Expand calendar days with the same window and slot length as creation.
 *
 * The results page calls this for "add this day's hours" on range and
 * specific-day events. Datetime events have no window, so this returns null
 * and the caller rejects the request.
 *
 * @param config - Event row. Edit columns are ignored.
 * @param days - `yyyy-MM-dd` organizer calendar days.
 * @returns Slot keys, or null when a day is invalid or the mode has no window.
 * @example
 * ```ts
 * slotKeysForDays(event, ["2026-11-02"]);
 * ```
 */
export function slotKeysForDays(
  config: EventSlotConfig,
  days: string[],
): string[] | null {
  if (config.dateMode === "datetimes" || config.dateMode === "fixed") return null;
  if (days.length === 0) return null;

  const keys: string[] = [];
  for (const day of days) {
    if (!isCalendarDay(day)) return null;
    const dayKeys = generateBaseSlotKeys({
      ...config,
      dateMode: "specific",
      specificDays: JSON.stringify([day]),
      rangeStart: null,
      rangeEnd: null,
      specificDatetimes: null,
      addedSlots: null,
      removedSlots: null,
    });
    // A zero-length window would add a day that nobody can answer.
    if (dayKeys.length === 0) return null;
    for (const key of dayKeys) {
      if (!keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

/**
 * Plan candidate additions without writing.
 *
 * The slots route calls this after it has checked the organizer key.
 * Keys already on the event are skipped. If every key was already there,
 * the plan fails so the UI can say so. Restoring a removed slot records a
 * new `addedAt` so earlier answers stay unanswered.
 *
 * @param config - Current event row, including edit columns.
 * @param rawKeys - Requested keys, not yet canonicalized.
 * @param nowIso - UTC instant stored on each new record.
 * @returns The next `added_slots` / `removed_slots` JSON values.
 * @throws Never. Invalid input is `{ ok: false }`.
 */
export function planAddSlotKeys(
  config: EventSlotConfig,
  rawKeys: string[],
  nowIso: string,
): { ok: true; plan: SlotEditPlan } | { ok: false; error: SlotEditError } {
  if (rawKeys.length === 0) return { ok: false, error: "dates_required" };

  const current = new Set(generateSlotKeys(config));
  const inserted: string[] = [];
  for (const raw of rawKeys) {
    const key = canonicalizeSlotKey(config, raw);
    if (!key) return { ok: false, error: "invalid_slot" };
    if (current.has(key) || inserted.includes(key)) continue;
    inserted.push(key);
  }

  if (inserted.length === 0) return { ok: false, error: "slot_exists" };
  if (current.size + inserted.length > SLOT_TOTAL_CAP) {
    return { ok: false, error: "too_many" };
  }

  const addedByKey = new Map(
    parseAddedSlots(config.addedSlots).map((item) => [item.slotKey, item]),
  );
  const removed = new Set(parseRemovedSlots(config.removedSlots));
  for (const key of inserted) {
    removed.delete(key);
    addedByKey.set(key, { slotKey: key, addedAt: nowIso });
  }

  const base = new Set(generateBaseSlotKeys(config));
  return {
    ok: true,
    plan: {
      added: [...addedByKey.values()].sort((a, b) =>
        compareSlotKeys(a.slotKey, b.slotKey),
      ),
      // Removed only needs to hide original grid keys.
      removed: [...removed].filter((key) => base.has(key)),
      inserted,
    },
  };
}

/**
 * Plan removal of one candidate.
 *
 * Blocks the confirmed slot and the last remaining slot. A base-grid key is
 * listed in `removed`; a key that only existed as an addition is dropped
 * from `added`. The route then deletes that key from each answer.
 *
 * @param config - Current event row.
 * @param slotKey - Candidate to remove. Must already be canonical.
 * @param confirmedSlot - Organizer's confirmed key, if any.
 * @returns The next edit columns.
 */
export function planRemoveSlot(
  config: EventSlotConfig,
  slotKey: string,
  confirmedSlot: string | null,
): { ok: true; plan: SlotEditPlan } | { ok: false; error: SlotEditError } {
  const current = generateSlotKeys(config);
  if (!current.includes(slotKey)) return { ok: false, error: "not_a_candidate" };
  if (confirmedSlot != null && confirmedSlot === slotKey) {
    return { ok: false, error: "confirmed_slot" };
  }
  // An event with zero slots cannot be answered or confirmed.
  if (current.length <= 1) return { ok: false, error: "last_slot" };

  const base = new Set(generateBaseSlotKeys(config));
  const added = parseAddedSlots(config.addedSlots).filter(
    (item) => item.slotKey !== slotKey,
  );
  const removed = parseRemovedSlots(config.removedSlots);
  if (base.has(slotKey) && !removed.includes(slotKey)) {
    removed.push(slotKey);
  }

  return {
    ok: true,
    plan: { added, removed, inserted: [] },
  };
}
