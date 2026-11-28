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

/**
 * Small prerequisite set loaded on every default E2E run.
 *
 * {@link resetE2eDatabase} inserts this before Playwright opens a browser.
 * Specs that create an event do that through the form; this row is only the
 * data that must already be there.
 */
export const baseline: FixtureSet = {
  name: "baseline",
  events: [event],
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
  ],
};
