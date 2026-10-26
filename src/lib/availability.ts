/**
 * Invitee answer states and the JSON shapes stored in `availabilities.slots`.
 *
 * Legacy rows are a `string[]` of yes-only slot keys. New rows are a map of
 * slot key → `"yes" | "maybe"`. Parsers accept both so production Turso data
 * keeps working without a rewrite.
 */

export type AnswerState = "yes" | "maybe";
export type SlotAnswers = Record<string, AnswerState>;

export const YES_SCORE = 1;
export const MAYBE_SCORE = 0.5;

/**
 * Read one availability `slots` column into a yes/maybe map.
 *
 * Arrays become all-yes (pre-maybe schema). Objects keep `"yes"` / `"maybe"`.
 * Invalid JSON or unknown values become an empty map so results never 500.
 *
 * @param raw - JSON text from {@link availabilities.slots}.
 * @returns Slot key → state. Missing keys are treated as no.
 * @example
 * ```ts
 * parseAvailabilitySlots('["2026-10-19T09"]');
 * parseAvailabilitySlots('{"2026-10-19T09:00":"maybe"}');
 * ```
 */
export function parseAvailabilitySlots(raw: string): SlotAnswers {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const answers: SlotAnswers = {};
      for (const key of parsed) {
        // Legacy yes-only list.
        if (typeof key === "string" && key.length > 0) {
          answers[key] = "yes";
        }
      }
      return answers;
    }

    if (parsed && typeof parsed === "object") {
      const answers: SlotAnswers = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (value === "yes" || value === "maybe") {
          answers[key] = value;
        }
      }
      return answers;
    }
  } catch {
    return {};
  }

  return {};
}

/**
 * Drop one slot from a stored answer document.
 *
 * The organizer remove path calls this. Legacy yes-only arrays are rewritten
 * as a v2 map only when that slot was actually in the array. Other rows are
 * returned unchanged via null so a removal does not rewrite every response.
 *
 * @param raw - JSON text from `availabilities.slots`.
 * @param slotKey - Key to delete.
 * @returns Next JSON, or null when the key was not stored.
 * @example
 * ```ts
 * stripAnswerKey('["2026-10-19T09","2026-10-19T10"]', "2026-10-19T09");
 * ```
 */
export function stripAnswerKey(raw: string, slotKey: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  const answers = parseAvailabilitySlots(raw);
  if (!answers[slotKey]) return null;
  delete answers[slotKey];

  // Keep a legacy array's other yes keys, but store the v2 map from here on.
  if (Array.isArray(parsed) || (parsed && typeof parsed === "object")) {
    return serializeAvailabilitySlots(answers);
  }
  return null;
}

/**
 * Persist answers as the v2 object map (never a legacy array).
 *
 * @param answers - Current picker state; `"no"` / empty keys are omitted.
 * @returns JSON for `availabilities.slots`.
 */
export function serializeAvailabilitySlots(answers: SlotAnswers): string {
  const cleaned: SlotAnswers = {};
  for (const [key, value] of Object.entries(answers)) {
    if (value === "yes" || value === "maybe") {
      cleaned[key] = value;
    }
  }
  return JSON.stringify(cleaned);
}

/**
 * Normalize POST bodies that may still send a yes-only `slots` array.
 *
 * @param body - `{ answers }` and/or legacy `{ slots }`.
 * @returns Combined map; `answers` wins when both are present for a key.
 */
export function normalizeSubmitAnswers(body: {
  answers?: unknown;
  slots?: unknown;
}): SlotAnswers {
  const fromLegacy =
    Array.isArray(body.slots) && body.slots.every((item) => typeof item === "string")
      ? parseAvailabilitySlots(JSON.stringify(body.slots))
      : {};

  if (body.answers && typeof body.answers === "object" && !Array.isArray(body.answers)) {
    const fromMap = parseAvailabilitySlots(JSON.stringify(body.answers));
    return { ...fromLegacy, ...fromMap };
  }

  return fromLegacy;
}

/**
 * Rank weight for one person on one slot.
 *
 * @param answers - That person's map.
 * @param slotKey - Organizer slot key.
 * @returns `1` yes, `0.5` maybe, `0` no / absent.
 */
export function scoreAnswer(answers: SlotAnswers, slotKey: string): number {
  const state = answers[slotKey];
  if (state === "yes") return YES_SCORE;
  if (state === "maybe") return MAYBE_SCORE;
  return 0;
}

/**
 * How many slots the invitee marked yes or maybe.
 *
 * @param answers - Picker state.
 * @returns Count used to require at least one answer.
 */
export function countAnsweredSlots(answers: SlotAnswers): number {
  return Object.values(answers).filter(
    (state) => state === "yes" || state === "maybe",
  ).length;
}

/**
 * Cycle empty → yes → maybe → empty on the answer grid.
 *
 * @param current - Existing state or unset (no).
 * @returns Next state, or `undefined` when returning to no.
 */
export function cycleAnswerState(
  current: AnswerState | undefined,
): AnswerState | undefined {
  if (current === undefined) return "yes";
  if (current === "yes") return "maybe";
  return undefined;
}

/**
 * Keep only keys that exist on this event.
 *
 * @param answers - Submitted map.
 * @param validSlots - `generateSlotKeys` result.
 * @returns Filtered map.
 */
export function filterAnswersToEvent(
  answers: SlotAnswers,
  validSlots: Set<string>,
): SlotAnswers {
  const next: SlotAnswers = {};
  for (const [key, value] of Object.entries(answers)) {
    if (validSlots.has(key) && (value === "yes" || value === "maybe")) {
      next[key] = value;
    }
  }
  return next;
}
