/**
 * Invitee answer states and the JSON shapes stored in `availabilities.slots`.
 *
 * Legacy rows are a `string[]` of yes-only slot keys, or a map of
 * slot key → `"yes" | "maybe"` where a missing key means 不可.
 * New rows also store `"no"` and `"unanswered"` so an untouched cell is not
 * 不可. Parsers accept every shape so production Turso data keeps working
 * without a rewrite.
 */

export type AnswerState = "yes" | "maybe" | "no" | "unanswered";
export type SlotAnswers = Record<string, AnswerState>;

/**
 * POST body flag for the grey-start grid.
 *
 * Older clients omit it and still mean "missing key = 不可".
 * {@link answersForStorage} reads this so a new submit can store 未回答.
 */
export const ANSWER_GRID_VERSION = 3;

/** Display names stored on an answer. Longer text is rejected. */
export const DISPLAY_NAME_MAX = 80;

/**
 * Normalize an invitee name before it is stored.
 *
 * `POST /api/events/[id]/availability` calls this. Control characters are
 * removed so a name cannot break a log line. Empty and over-long names fail
 * with a stable code the share form already understands.
 *
 * @param value - Raw `displayName` from the JSON body.
 * @returns The stored name, or why it was rejected.
 * @example
 * ```ts
 * readDisplayName("  田中  ");
 * ```
 */
export function readDisplayName(
  value: unknown,
): { ok: true; name: string } | { ok: false; error: "name_required" | "name_too_long" } {
  if (typeof value !== "string") return { ok: false, error: "name_required" };
  const name = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!name) return { ok: false, error: "name_required" };
  if (name.length > DISPLAY_NAME_MAX) return { ok: false, error: "name_too_long" };
  return { ok: true, name };
}

export const YES_SCORE = 1;
export const MAYBE_SCORE = 0.5;

/**
 * Whether a schedule poll still accepts new たぶん marks.
 *
 * The availability POST, the results loader, and the edit form call this.
 * Null is an event created before the column existed, and it stays allowed.
 * Fixed attendance always allows 未定, which is stored with the same mark.
 *
 * @param stored - `events.allow_maybe`. `0` / false is off. Null and `1` are on.
 * @param dateMode - When `"fixed"`, 未定 stays available.
 * @returns Whether a new maybe answer is valid.
 * @example
 * ```ts
 * eventAllowsMaybe(null, "range");
 * ```
 */
export function eventAllowsMaybe(
  stored: number | boolean | null | undefined,
  dateMode?: string,
): boolean {
  // 出欠の「未定」is not the schedule たぶん switch.
  if (dateMode === "fixed") return true;
  if (stored === false || stored === 0) return false;
  return true;
}

/**
 * True when any stored mark is たぶん.
 *
 * The edit route uses this to decide whether turning the switch off needs
 * a confirm, and the availability POST uses it to reject a new maybe.
 *
 * @param answers - Marks for one response, or a merged map.
 * @returns Whether たぶん appears.
 * @example
 * ```ts
 * answersIncludeMaybe({ "2026-11-02T10:00": "maybe" });
 * ```
 */
export function answersIncludeMaybe(answers: SlotAnswers): boolean {
  return Object.values(answers).some((state) => state === "maybe");
}

/**
 * True when this submit must be rejected because たぶん is turned off.
 *
 * `POST /api/events/[id]/availability` calls this after it builds the map
 * it would store. Fixed attendance never reaches a false {@link eventAllowsMaybe}.
 *
 * @param answers - Map about to be written.
 * @param allowMaybe - Result of {@link eventAllowsMaybe}.
 * @returns Whether the handler should answer `maybe_disabled`.
 * @example
 * ```ts
 * maybeAnswerRejected({ "2026-11-02T10:00": "maybe" }, false);
 * ```
 */
export function maybeAnswerRejected(answers: SlotAnswers, allowMaybe: boolean): boolean {
  return !allowMaybe && answersIncludeMaybe(answers);
}

/**
 * Show a saved たぶん as 未回答 when the organizer turned it off.
 *
 * The share form calls this while the invitee is editing. The database row
 * keeps たぶん until they submit. On screen the cell is unselected, so the
 * choices are 行ける, 不可, and 未回答.
 *
 * @param answers - Stored or in-progress marks.
 * @param allowMaybe - False only for a schedule poll with the switch off.
 * @returns A map the grid can cycle without landing on たぶん.
 * @example
 * ```ts
 * presentAnswers({ "2026-11-02T10:00": "maybe" }, false);
 * ```
 */
export function presentAnswers(answers: SlotAnswers, allowMaybe: boolean): SlotAnswers {
  if (allowMaybe) return answers;
  const next: SlotAnswers = {};
  for (const [key, value] of Object.entries(answers)) {
    // A leftover たぶん cannot be selected again. It starts grey.
    next[key] = value === "maybe" ? "unanswered" : value;
  }
  return next;
}

/**
 * True when a JSON value is one of the four stored marks.
 *
 * {@link parseAvailabilitySlots} uses this so a typo cannot become a mark.
 *
 * @param value - One entry from the `slots` object.
 * @returns Whether it is safe to keep.
 */
function isAnswerState(value: unknown): value is AnswerState {
  return (
    value === "yes" ||
    value === "maybe" ||
    value === "no" ||
    value === "unanswered"
  );
}

/**
 * Read one availability `slots` column into a mark map.
 *
 * Arrays become all-yes (pre-maybe schema). Objects keep yes, maybe, no,
 * and unanswered. A missing key is left missing: legacy readers still treat
 * that as 不可, except a slot added after the submit.
 * Invalid JSON or unknown values are dropped so results never 500.
 *
 * @param raw - JSON text from the `availabilities.slots` column.
 * @returns Slot key → state. Omissions are not filled in here.
 * @example
 * ```ts
 * parseAvailabilitySlots('["2026-10-19T09"]');
 * parseAvailabilitySlots('{"2026-10-19T09:00":"unanswered"}');
 * ```
 */
export function parseAvailabilitySlots(raw: string): SlotAnswers {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const answers: SlotAnswers = {};
      for (const key of parsed) {
        // Legacy yes-only list. Those rows never stored 未回答.
        if (typeof key === "string" && key.length > 0) {
          answers[key] = "yes";
        }
      }
      return answers;
    }

    if (parsed && typeof parsed === "object") {
      const answers: SlotAnswers = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (isAnswerState(value)) {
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
  const answers = parseAvailabilitySlots(raw);
  if (!answers[slotKey]) return null;
  delete answers[slotKey];

  // A JSON primitive never contains a slot key, so only an array or object reaches here.
  // Rewrite it as the v2 map, including the other yes keys from a legacy array.
  return serializeAvailabilitySlots(answers);
}

/**
 * Persist answers as an object map (never a legacy array).
 *
 * Yes, maybe, no, and unanswered are all written. Dropping unanswered would
 * make the next read treat that cell as 不可.
 *
 * @param answers - Marks to store. Unknown values are omitted.
 * @returns JSON for `availabilities.slots`.
 */
export function serializeAvailabilitySlots(answers: SlotAnswers): string {
  const cleaned: SlotAnswers = {};
  for (const [key, value] of Object.entries(answers)) {
    if (isAnswerState(value)) {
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
 * Unanswered weighs 0, same as 不可, but {@link computeOverlap} does not
 * put it in the no count. This helper is only the numeric weight.
 *
 * @param answers - That person's map.
 * @param slotKey - Organizer slot key.
 * @returns `1` yes, `0.5` maybe, `0` no / unanswered / absent.
 */
/**
 * Read one person's mark, treating `T17` and `T17:00` as the same clock.
 *
 * Results and the answer form call this so a legacy hourly yes still shows
 * after the grid is rewritten with minutes. A `:30` key has no hourly alias.
 * The stored JSON is not rewritten.
 *
 * @param answers - One response, already parsed.
 * @param slotKey - Candidate key, legacy `THH` or `THH:mm`.
 * @returns The stored mark, or undefined when this clock was not stored.
 * @example
 * ```ts
 * answerStateAt({ "2026-11-02T17": "yes" }, "2026-11-02T17:00");
 * ```
 */
export function answerStateAt(answers: SlotAnswers, slotKey: string): AnswerState | undefined {
  const direct = answers[slotKey];
  if (direct) return direct;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2})(?::(\d{2}))?$/.exec(slotKey);
  if (!match) return undefined;
  const minute = match[3] == null ? 0 : Number(match[3]);
  // :30 is its own slot. Only a whole hour has two stored spellings.
  if (minute !== 0) return undefined;
  const other = match[3] == null ? `${match[1]}T${match[2]}:00` : `${match[1]}T${match[2]}`;
  return answers[other];
}

export function scoreAnswer(answers: SlotAnswers, slotKey: string): number {
  const state = answerStateAt(answers, slotKey);
  if (state === "yes") return YES_SCORE;
  if (state === "maybe") return MAYBE_SCORE;
  return 0;
}

/**
 * How many slots the invitee marked yes or maybe.
 *
 * Unanswered and 不可 do not count. The share form and the POST handler
 * use this to require at least one real mark while still allowing grey cells.
 *
 * @param answers - Picker state.
 * @returns Count of yes and maybe cells.
 */
export function countAnsweredSlots(answers: SlotAnswers): number {
  return Object.values(answers).filter(
    (state) => state === "yes" || state === "maybe",
  ).length;
}

/**
 * How many fixed-time options the invitee actually chose.
 *
 * 不参加 counts. The attendance form uses this so "not going" is a finished
 * answer. The scheduling grid still uses {@link countAnsweredSlots}, which
 * ignores 不可.
 *
 * @param answers - Marks for the decided blocks.
 * @returns Count of yes, no, and maybe. Unanswered is left out.
 */
export function countChosenAnswers(answers: SlotAnswers): number {
  return Object.values(answers).filter(
    (state) => state === "yes" || state === "no" || state === "maybe",
  ).length;
}

export type AnswerTally = {
  yes: number;
  maybe: number;
  no: number;
  unanswered: number;
  /** Yes, maybe, and no. Grey cells stay out of this count. */
  answered: number;
};

/**
 * Count every grid state, including 不可 and cells still grey.
 *
 * The answer bar calls this so the four numbers add up to the cells on
 * screen. {@link countAnsweredSlots} stays the submit check and still
 * ignores 不可.
 *
 * @param slotKeys - Cells currently shown, in organizer-key order.
 * @param answers - Marks for those keys. A missing key is unanswered.
 * @returns Counts for yes, maybe, no, unanswered, and the answered total.
 * @example
 * ```ts
 * summarizeAnswerGrid(["2026-11-05T09:00"], { "2026-11-05T09:00": "no" });
 * ```
 */
export function summarizeAnswerGrid(slotKeys: string[], answers: SlotAnswers): AnswerTally {
  let yes = 0;
  let maybe = 0;
  let no = 0;
  let unanswered = 0;
  for (const key of slotKeys) {
    const state = answers[key];
    // 不可 is an answer. Only grey and a missing key stay unanswered.
    if (state === "yes") yes += 1;
    else if (state === "maybe") maybe += 1;
    else if (state === "no") no += 1;
    else unanswered += 1;
  }
  return { yes, maybe, no, unanswered, answered: yes + maybe + no };
}

/**
 * Cycle the answer grid one tap.
 *
 * With maybe allowed, grey opens on 行ける and then repeats
 * 行ける → たぶん → 不可. With maybe off, たぶん is skipped:
 * 未回答 → 行ける → 不可 → 行ける. A leftover たぶん is treated as grey
 * so it cannot be selected again. {@link AvailabilityGrid} calls this.
 *
 * @param current - Existing state, or unset when the cell is still grey.
 * @param options - `allowMaybe` false skips たぶん. Omitted means allowed.
 * @returns The next mark. Never returns to unanswered after the first tap.
 * @example
 * ```ts
 * cycleAnswerState("yes", { allowMaybe: false });
 * ```
 */
export function cycleAnswerState(
  current: AnswerState | undefined,
  options?: { allowMaybe?: boolean },
): AnswerState {
  const allowMaybe = options?.allowMaybe !== false;
  // Grey, a missing key, and a leftover たぶん when it is off all open on 行ける.
  if (current === undefined || current === "unanswered" || (!allowMaybe && current === "maybe")) {
    return "yes";
  }
  if (current === "yes") return allowMaybe ? "maybe" : "no";
  if (current === "maybe") return "no";
  return "yes";
}

/**
 * Copy a picker map and mark every untouched candidate as unanswered.
 *
 * The share form and the demo call this at submit time. Keys already set
 * to yes, maybe, or no are kept, so an edited legacy response (blanks
 * hydrated to 不可) is not rewritten as 未回答.
 *
 * @param answers - Current taps. Missing keys are still grey.
 * @param slotKeys - Candidates on screen, organizer slot keys.
 * @returns A map that stores 未回答 distinctly from 不可.
 * @example
 * ```ts
 * markUntouchedAsUnanswered({ "2026-10-19T09:00": "yes" }, ["2026-10-19T09:00", "2026-10-19T10:00"]);
 * ```
 */
export function markUntouchedAsUnanswered(
  answers: SlotAnswers,
  slotKeys: readonly string[],
): SlotAnswers {
  const next: SlotAnswers = { ...answers };
  for (const key of slotKeys) {
    // Already tapped, including an explicit 不可 from an older response.
    if (next[key] !== undefined) continue;
    next[key] = "unanswered";
  }
  return next;
}

/**
 * Decide which marks to write for one submit.
 *
 * A version-3 body, or any body that already contains no / unanswered,
 * stores every current candidate. A slot the client left out becomes
 * unanswered (a candidate added while the form was open). Older clients
 * omit the version and only send yes / maybe; those omissions stay absent
 * so existing "blank means 不可" rows do not change meaning.
 *
 * The availability POST handler calls this after it knows the event's keys.
 *
 * @param submitted - Normalized body from {@link normalizeSubmitAnswers}.
 * @param validSlots - {@link generateSlotKeys} for this event.
 * @param version - {@link ANSWER_GRID_VERSION} from the new grid, or omitted.
 * @returns The map {@link serializeAvailabilitySlots} should store.
 * @example
 * ```ts
 * answersForStorage({ "2026-10-19T09:00": "yes" }, ["2026-10-19T09:00", "2026-10-19T10:00"], 3);
 * ```
 */
export function answersForStorage(
  submitted: SlotAnswers,
  validSlots: Iterable<string>,
  version?: number,
): SlotAnswers {
  const explicitBlank = Object.values(submitted).some(
    (state) => state === "no" || state === "unanswered",
  );
  // Old clients never send the version or an explicit blank.
  const storeBlanks = version === ANSWER_GRID_VERSION || explicitBlank;
  const next: SlotAnswers = {};

  for (const key of validSlots) {
    const value = submitted[key];
    if (isAnswerState(value)) {
      next[key] = value;
      continue;
    }
    if (storeBlanks) {
      next[key] = "unanswered";
    }
  }

  return next;
}

/**
 * Keep only keys that exist on this event.
 *
 * {@link answersForStorage} is what the POST handler uses, because it also
 * fills untouched slots. This helper only drops stale keys, and it keeps
 * no and unanswered so a filtered map cannot turn 未回答 back into a blank.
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
    if (validSlots.has(key) && isAnswerState(value)) {
      next[key] = value;
    }
  }
  return next;
}
