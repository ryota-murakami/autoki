import { eq } from "drizzle-orm";
import { ensureDb } from "@/lib/db";
import { availabilities, type Event } from "@/lib/db/schema";
import { eventAllowsMaybe, parseAvailabilitySlots, type SlotAnswers } from "@/lib/availability";
import {
  addedAtForSlots,
  computeOverlap,
  generateSlotKeys,
  getBestSlots,
  resolveSlotDuration,
  type PublicBestSlot,
  type SlotOverlap,
} from "@/lib/slots";

export type ParsedResponse = {
  id: string;
  displayName: string;
  answers: SlotAnswers;
  createdAt: string;
};

export type { PublicBestSlot };

export type EventResult = {
  slotKeys: string[];
  overlaps: SlotOverlap[];
  bestSlots: SlotOverlap[];
  responses: ParsedResponse[];
  durationMinutes: number;
  confirmedSlot: string | null;
  /** Slot key → ISO time it was added. Original slots are absent. */
  addedAtBySlot: Record<string, string>;
};

/**
 * Load answers and rank the overlap for one event.
 *
 * The organizer results route and the public highlights route both call
 * this so the recommended times cannot drift. It does not check the
 * organizer key; callers decide what to return.
 *
 * @param event - Row already loaded from `events`.
 * @returns Slot keys, per-person answers, and the top overlaps.
 * @example
 * ```ts
 * const result = await loadEventResult(event);
 * ```
 */
export async function loadEventResult(event: Event): Promise<EventResult> {
  const db = await ensureDb();
  const rows = await db
    .select()
    .from(availabilities)
    .where(eq(availabilities.eventId, event.id));

  const responses = rows.map((row) => ({
    id: row.id,
    displayName: row.displayName,
    answers: parseAvailabilitySlots(row.slots),
    createdAt: row.createdAt,
  }));
  const slotKeys = generateSlotKeys(event);
  const addedAtBySlot = addedAtForSlots(event, slotKeys);
  const overlaps = computeOverlap(
    slotKeys,
    responses,
    event.organizerTimezone,
    addedAtBySlot,
    // たぶん stays in the names. It only leaves the score when the switch is off.
    { countMaybe: eventAllowsMaybe(event.allowMaybe, event.dateMode) },
  );

  return {
    slotKeys,
    overlaps,
    bestSlots: getBestSlots(overlaps, 5),
    responses,
    durationMinutes: resolveSlotDuration(event),
    confirmedSlot: event.confirmedSlot ?? null,
    addedAtBySlot,
  };
}

/**
 * Drop attendee names before a public response.
 *
 * {@link loadEventResult} keeps names for the organizer heatmap. The
 * highlights route calls this so the answer page can rank times
 * without listing who said yes.
 *
 * @param slot - One ranked overlap.
 * @returns Counts only.
 * @example
 * ```ts
 * toPublicBestSlot(bestSlots[0]);
 * ```
 */
export function toPublicBestSlot(slot: SlotOverlap): PublicBestSlot {
  return {
    slotKey: slot.slotKey,
    score: slot.score,
    yesCount: slot.yesCount,
    maybeCount: slot.maybeCount,
    everyoneCanAttend: slot.everyoneCanAttend,
    everyoneYes: slot.everyoneYes,
    responseCount: slot.yesCount + slot.maybeCount + slot.noCount + slot.unansweredCount,
  };
}
