import type { NewEvent } from "../../src/lib/db/schema";
import { generateSlotKeys } from "../../src/lib/slots";
import type { NewAvailability } from "./types";

/** Day the baseline event uses. Crowd events start on this day and move forward. */
export const FIXTURE_DAY = "2026-12-01";

/** Timestamp stored on every baseline row so a reset is byte-for-row identical. */
export const FIXTURE_CREATED_AT = "2026-11-01T00:00:00.000Z";

/**
 * One range event on a single day, 09:00–10:00 Asia/Tokyo, 60-minute slots.
 *
 * Fixture modules call this so inserted columns match {@link events} and
 * {@link generateSlotKeys} later returns the same keys the answer grid shows.
 *
 * @param input - Identity fields that differ per row. The schedule stays fixed.
 * @returns Insert row. `idempotencyKey` is null so the unique index allows every fixture.
 */
export function rangeEvent(input: {
  id: string;
  title: string;
  organizerKey: string;
  day: string;
  createdAt: string;
}): NewEvent {
  return {
    id: input.id,
    title: input.title,
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart: input.day,
    rangeEnd: input.day,
    specificDays: null,
    timeStart: 9,
    timeEnd: 10,
    slotDurationMinutes: 60,
    timeStartMinutes: 9 * 60,
    timeEndMinutes: 10 * 60,
    specificDatetimes: null,
    organizerKey: input.organizerKey,
    confirmedSlot: null,
    addedSlots: null,
    removedSlots: null,
    allowMaybe: 1,
    idempotencyKey: null,
    createdAt: input.createdAt,
  };
}

/**
 * JSON map of every generated slot to one answer.
 *
 * {@link rangeEvent} rows call {@link generateSlotKeys} here so the stored
 * JSON is the same shape `POST /api/events/[id]/availability` writes.
 *
 * @param event - Row about to be inserted.
 * @param state - Mark applied to each candidate.
 * @returns `availabilities.slots` text.
 * @throws When the event would render an empty grid.
 */
export function answerSlots(event: NewEvent, state: "yes" | "no" | "maybe"): string {
  const keys = generateSlotKeys(event);
  // An empty grid would 404 the results table and hide a bad fixture day.
  if (keys.length === 0) {
    throw new Error(`Fixture event ${event.id} has no slots`);
  }
  const slots: Record<string, "yes" | "no" | "maybe"> = {};
  for (const key of keys) {
    slots[key] = state;
  }
  return JSON.stringify(slots);
}

/**
 * One availability row pointing at a fixture event.
 *
 * Crowd and baseline both call this. The id must pass the public-id check
 * the results API uses, and the timestamp is chosen by the caller so two
 * resets insert the same text.
 *
 * @param input - Identity, the parent event, and the mark for every slot.
 * @returns Insert row.
 */
export function answerRow(input: {
  id: string;
  event: NewEvent;
  displayName: string;
  state: "yes" | "no" | "maybe";
  createdAt: string;
}): NewAvailability {
  return {
    id: input.id,
    eventId: input.event.id,
    displayName: input.displayName,
    slots: answerSlots(input.event, input.state),
    createdAt: input.createdAt,
  };
}
