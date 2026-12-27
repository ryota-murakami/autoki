import type { NewEvent } from "../../src/lib/db/schema";
import { generateSlotKeys } from "../../src/lib/slots";
import { answerRow, FIXTURE_CREATED_AT, FIXTURE_DAY, rangeEvent } from "./build";
import type { FixtureSet } from "./types";

/** Public id of the prerequisite event. The results spec opens `/e/` plus this. */
export const BASELINE_EVENT_ID = "e2eFixEvt01";

/** Organizer key stored in plaintext, the same way `POST /api/events` stores one. */
export const BASELINE_ORGANIZER_KEY = "e2eFixKey000001";

/** Title. The `[test]` prefix marks the row internal in analytics. */
export const BASELINE_TITLE = "[test] 前提の打ち合わせ";

/** Seeded guest who answered yes. The results spec looks for this name. */
export const BASELINE_YES_NAME = "前提の佐藤";

/** Seeded guest who answered no. */
export const BASELINE_NO_NAME = "前提の鈴木";

const event = rangeEvent({
  id: BASELINE_EVENT_ID,
  title: BASELINE_TITLE,
  organizerKey: BASELINE_ORGANIZER_KEY,
  day: FIXTURE_DAY,
  createdAt: FIXTURE_CREATED_AT,
});

/** Empty grid. Results and the unlocked edit screen read this and do not write it. */
export const EMPTY_EVENT_ID = "e2eFixEmpty1";
export const EMPTY_ORGANIZER_KEY = "e2eFixKeyEmpty1";

/** Already confirmed. Screenshots and the read-only results spec use this. */
export const CONFIRMED_EVENT_ID = "e2eFixConf01";
export const CONFIRMED_ORGANIZER_KEY = "e2eFixKeyConf01";

/** Unconfirmed, with answers. The confirm spec is the one test that writes it. */
export const CONFIRM_TARGET_ID = "e2eFixConf02";
export const CONFIRM_TARGET_KEY = "e2eFixKeyConf02";

/** Decided time and one attendance. */
export const FIXED_EVENT_ID = "e2eFixFixed1";
export const FIXED_ORGANIZER_KEY = "e2eFixKeyFixed1";

/** Schedule poll with たぶん turned off. */
export const NO_MAYBE_EVENT_ID = "e2eFixNoMay1";
export const NO_MAYBE_ORGANIZER_KEY = "e2eFixKeyNoMay1";

/** Has a たぶん answer, so the edit screen can show the turn-off dialog. */
export const MAYBE_EVENT_ID = "e2eFixMaybe1";
export const MAYBE_ORGANIZER_KEY = "e2eFixKeyMaybe1";

/** No answers. The settings spec saves a new title here. */
export const EDIT_EVENT_ID = "e2eFixEdit001";
export const EDIT_ORGANIZER_KEY = "e2eFixKeyEdit01";

/** No answers. The answer screenshot flow submits on this id, which stays stable. */
export const ANSWER_EVENT_ID = "e2eFixAnswr1";
export const ANSWER_ORGANIZER_KEY = "e2eFixKeyAnswr1";

/** Two slots and one answer. The candidate editor can remove one. */
export const SLOT_EVENT_ID = "e2eFixSlot001";
export const SLOT_ORGANIZER_KEY = "e2eFixKeySlot01";

/** Two days with the same score. Neither row is the primary confirm button. */
export const TIE_EVENT_ID = "e2eFixTie0001";
export const TIE_ORGANIZER_KEY = "e2eFixKeyTie001";

/**
 * Copy a one-hour range event onto another day.
 *
 * {@link baseline} calls this for every extra prerequisite row. The day
 * string is fixed so a reset inserts the same slot keys.
 *
 * @param input - Identity fields. The schedule stays 09:00–10:00 unless overridden.
 * @returns Insert row.
 */
function extraEvent(input: {
  id: string;
  title: string;
  organizerKey: string;
  day: string;
}): NewEvent {
  return rangeEvent({ ...input, createdAt: FIXTURE_CREATED_AT });
}

const emptyEvent = extraEvent({
  id: EMPTY_EVENT_ID,
  title: "[test] 回答なし",
  organizerKey: EMPTY_ORGANIZER_KEY,
  day: "2026-12-02",
});

const confirmedEvent = extraEvent({
  id: CONFIRMED_EVENT_ID,
  title: "[test] 確定済み",
  organizerKey: CONFIRMED_ORGANIZER_KEY,
  day: "2026-12-03",
});
const confirmedSlot = generateSlotKeys(confirmedEvent)[0];
if (!confirmedSlot) {
  throw new Error(`Fixture ${CONFIRMED_EVENT_ID} has no slot to confirm`);
}

const confirmTarget = extraEvent({
  id: CONFIRM_TARGET_ID,
  title: "[test] 確定する",
  organizerKey: CONFIRM_TARGET_KEY,
  day: "2026-12-04",
});

const fixedEvent: NewEvent = {
  ...extraEvent({
    id: FIXED_EVENT_ID,
    title: "[test] 出欠の前提",
    organizerKey: FIXED_ORGANIZER_KEY,
    day: "2026-12-05",
  }),
  dateMode: "fixed",
  timeEnd: 11,
  timeEndMinutes: 11 * 60,
  specificDatetimes: JSON.stringify(["2026-12-05T09:00/11:00"]),
};

const noMaybeEvent: NewEvent = {
  ...extraEvent({
    id: NO_MAYBE_EVENT_ID,
    title: "[test] たぶんなし",
    organizerKey: NO_MAYBE_ORGANIZER_KEY,
    day: "2026-12-06",
  }),
  allowMaybe: 0,
};

const maybeEvent = extraEvent({
  id: MAYBE_EVENT_ID,
  title: "[test] たぶんあり",
  organizerKey: MAYBE_ORGANIZER_KEY,
  day: "2026-12-07",
});

const editEvent = extraEvent({
  id: EDIT_EVENT_ID,
  title: "[test] 設定を直す",
  organizerKey: EDIT_ORGANIZER_KEY,
  // The settings spec saves this row. A day that has already passed is times_passed.
  day: "2027-03-16",
});

const answerEvent = extraEvent({
  id: ANSWER_EVENT_ID,
  title: "[test] 回答の前提",
  organizerKey: ANSWER_ORGANIZER_KEY,
  day: "2026-12-09",
});

const slotEvent: NewEvent = {
  ...extraEvent({
    id: SLOT_EVENT_ID,
    title: "[test] 候補を直す",
    organizerKey: SLOT_ORGANIZER_KEY,
    // Removing a candidate saves the edit form. A day that has already ended is times_passed.
    day: "2027-03-17",
  }),
  timeEnd: 11,
  timeEndMinutes: 11 * 60,
};

const tieEvent: NewEvent = {
  ...extraEvent({
    id: TIE_EVENT_ID,
    title: "[test] 同点",
    organizerKey: TIE_ORGANIZER_KEY,
    day: "2026-12-11",
  }),
  dateMode: "datetimes",
  rangeStart: null,
  rangeEnd: null,
  specificDatetimes: JSON.stringify(["2026-12-08T10:00", "2026-12-10T10:00"]),
};

/**
 * Small prerequisite set loaded on every default E2E run.
 *
 * {@link resetE2eDatabase} inserts this before Playwright opens a browser.
 * Specs that create an event do that through the form; this row is only the
 * data that must already be there.
 */
export const baseline: FixtureSet = {
  name: "baseline",
  events: [
    event,
    emptyEvent,
    { ...confirmedEvent, confirmedSlot },
    confirmTarget,
    fixedEvent,
    noMaybeEvent,
    maybeEvent,
    editEvent,
    answerEvent,
    slotEvent,
    tieEvent,
  ],
  availabilities: [
    answerRow({
      id: "e2eFixAns01",
      event,
      displayName: BASELINE_YES_NAME,
      state: "yes",
      createdAt: FIXTURE_CREATED_AT,
    }),
    answerRow({
      id: "e2eFixAns02",
      event,
      displayName: BASELINE_NO_NAME,
      state: "no",
      createdAt: FIXTURE_CREATED_AT,
    }),
    answerRow({
      id: "e2eFixAns03",
      event: confirmedEvent,
      displayName: "確定の佐藤",
      state: "yes",
      createdAt: FIXTURE_CREATED_AT,
    }),
    answerRow({
      id: "e2eFixAns04",
      event: confirmTarget,
      displayName: "未確定の佐藤",
      state: "yes",
      createdAt: FIXTURE_CREATED_AT,
    }),
    answerRow({
      id: "e2eFixAns05",
      event: fixedEvent,
      displayName: "出欠の佐藤",
      state: "yes",
      createdAt: FIXTURE_CREATED_AT,
    }),
    answerRow({
      id: "e2eFixAns06",
      event: maybeEvent,
      displayName: "たぶんの佐藤",
      state: "maybe",
      createdAt: FIXTURE_CREATED_AT,
    }),
    answerRow({
      id: "e2eFixAns07",
      event: slotEvent,
      displayName: "候補の佐藤",
      state: "yes",
      createdAt: FIXTURE_CREATED_AT,
    }),
    answerRow({
      id: "e2eFixAns08",
      event: tieEvent,
      displayName: "同点の佐藤",
      state: "yes",
      createdAt: FIXTURE_CREATED_AT,
    }),
  ],
};
