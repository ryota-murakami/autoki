import { baseline } from "./baseline";
import { crowd } from "./crowd";
import type { FixtureSet } from "./types";

/** Sets `E2E_FIXTURE` can name. Add a file and a key here to ship another dataset. */
const SETS = {
  baseline,
  crowd,
} as const;

/** Name accepted by {@link fixtureNameFromEnv}. */
export type FixtureName = keyof typeof SETS;

/**
 * Read `E2E_FIXTURE`, defaulting to the small prerequisite set.
 *
 * {@link resetE2eDatabase} calls this once per reset. An empty value is the
 * default. Any other unknown name fails the reset instead of inserting nothing.
 *
 * @param env - Process environment. Tests pass a fake object; the script uses `process.env`.
 * @returns A key of {@link SETS}.
 * @throws When the variable names a set that is not registered.
 */
export function fixtureNameFromEnv(env: NodeJS.ProcessEnv = process.env): FixtureName {
  const raw = env.E2E_FIXTURE ?? "";
  // Unset and blank both load the set the specs know about.
  const name = raw === "" ? "baseline" : raw;
  if (!isFixtureName(name)) {
    throw new Error(
      `E2E_FIXTURE must be ${Object.keys(SETS).join(" or ")}, got ${raw}`,
    );
  }
  return name;
}

/**
 * Rows for one named set.
 *
 * `crowd` includes {@link baseline} first so `/e/e2eFixEvt01` exists in both
 * modes. {@link resetE2eDatabase} inserts the returned arrays in that order.
 *
 * @param name - Result of {@link fixtureNameFromEnv}.
 * @returns Events, then the answers that reference them.
 */
export function fixtureSet(name: FixtureName): FixtureSet {
  if (name === "baseline") return baseline;
  return {
    name: "crowd",
    events: [...baseline.events, ...crowd.events],
    availabilities: [...baseline.availabilities, ...crowd.availabilities],
  };
}

/**
 * Type guard for {@link FixtureName}.
 *
 * @param name - Raw environment value.
 * @returns Whether `name` is a key of {@link SETS}.
 */
function isFixtureName(name: string): name is FixtureName {
  return Object.prototype.hasOwnProperty.call(SETS, name);
}
