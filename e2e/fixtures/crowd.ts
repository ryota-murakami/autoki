import { answerRow, rangeEvent } from "./build";
import type { FixtureSet } from "./types";

/** Extra events beyond {@link baseline}. December 2026 has room for all of them. */
const EVENT_COUNT = 20;

/** Answers stored on each extra event. */
const PEOPLE_PER_EVENT = 30;

/**
 * Two-digit suffix so ids stay stable and within the public-id length.
 *
 * @param value - 1-based index.
 * @returns `01` … `30`.
 */
function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Large prerequisite set for screens that need many answers.
 *
 * Select it with `E2E_FIXTURE=crowd`. {@link fixtureSet} still prepends
 * {@link baseline}, so the seeded-results spec keeps the same event id.
 * Counts are fixed: 20 events and 30 answers each, titles start with `[test]`.
 */
export const crowd: FixtureSet = {
  name: "crowd",
  events: [],
  availabilities: [],
};

for (let eventIndex = 1; eventIndex <= EVENT_COUNT; eventIndex += 1) {
  const suffix = pad2(eventIndex);
  // Day 1 is the baseline date. Crowd starts the next day so the grids differ.
  const day = `2026-12-${pad2(eventIndex + 1)}`;
  const createdAt = new Date(Date.UTC(2026, 10, 1, 0, eventIndex, 0)).toISOString();
  const event = rangeEvent({
    id: `e2eCrdE${suffix}`,
    title: `[test] crowd ${suffix}`,
    organizerKey: `e2eCrdKey${suffix}`,
    day,
    createdAt,
  });
  crowd.events.push(event);

  for (let person = 1; person <= PEOPLE_PER_EVENT; person += 1) {
    // Every third person is a no. The pattern is a function of the indexes only.
    const state = (eventIndex + person) % 3 === 0 ? "no" : "yes";
    crowd.availabilities.push(
      answerRow({
        id: `e2eCrdA${suffix}${pad2(person)}`,
        event,
        displayName: `crowd${suffix}-${pad2(person)}`,
        state,
        createdAt,
      }),
    );
  }
}
