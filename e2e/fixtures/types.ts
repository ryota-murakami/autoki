import type { availabilities, NewEvent } from "../../src/lib/db/schema";

/** One row for `availabilities`, matching {@link availabilities}. */
export type NewAvailability = typeof availabilities.$inferInsert;

/**
 * Named rows loaded after Drizzle migrations.
 *
 * {@link fixtureSet} returns one of these. Specs do not insert these rows
 * themselves; the browser only reads them or creates new rows through the UI.
 */
export type FixtureSet = {
  /** Value of `E2E_FIXTURE` that selects this set. */
  name: string;
  events: NewEvent[];
  availabilities: NewAvailability[];
};
