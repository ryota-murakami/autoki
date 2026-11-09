import { zonedCalendarDay } from "@/lib/occasions/dates";

/** US Eastern calendar. Thanksgiving is defined in this zone, not UTC. */
export const ENGLISH_HOME_TIME_ZONE = "America/New_York";

/**
 * Which seasonal card {@link HomePage} shows on `/en`.
 *
 * `friendsgiving` is November through Thanksgiving. `holiday-party` is the
 * card that was already on the English homepage.
 */
export type EnglishHomeSeason = "friendsgiving" | "holiday-party";

/**
 * US Thanksgiving: the fourth Thursday of November.
 *
 * {@link englishHomeSeason} calls this so the cutoff is not hard-coded to
 * 2026-11-26. The Friendsgiving template uses the same Thursday.
 *
 * @param year - Calendar year in {@link ENGLISH_HOME_TIME_ZONE}.
 * @returns Local midnight of that Thursday.
 * @example
 * ```ts
 * usThanksgiving(2026);
 * ```
 */
export function usThanksgiving(year: number): Date {
  const november = 10;
  const thursday = 4;
  const first = new Date(year, november, 1);
  const delta = (thursday - first.getDay() + 7) % 7;
  // The first Thursday is day `1 + delta`; the fourth is three weeks later.
  return new Date(year, november, 1 + delta + 21);
}

/**
 * Choose the English homepage banner from the US Eastern calendar.
 *
 * Friendsgiving runs from November 1 through Thanksgiving, inclusive.
 * The next morning, and every month outside November, stays on the
 * holiday-party card. {@link EnglishHomePage} calls this while rendering
 * `/en` and passes the result into {@link HomePage}. The client must not
 * read the clock, or a request near midnight can hydrate a different card.
 *
 * @param now - Instant to place. The page passes `new Date()`; tests pass a fixed instant.
 * @param timeZone - IANA zone whose calendar decides the day. Defaults to US Eastern.
 * @returns `friendsgiving` inside the window, otherwise `holiday-party`.
 * @example
 * ```ts
 * englishHomeSeason(new Date("2026-11-26T17:00:00.000Z"));
 * ```
 */
export function englishHomeSeason(
  now: Date,
  timeZone = ENGLISH_HOME_TIME_ZONE,
): EnglishHomeSeason {
  const today = zonedCalendarDay(now, timeZone);
  // December office parties, and the rest of the year, keep the existing card.
  if (today.getMonth() !== 10) return "holiday-party";
  const thanksgiving = usThanksgiving(today.getFullYear());
  // Thanksgiving day itself still opens the Friendsgiving guide.
  if (today.getDate() <= thanksgiving.getDate()) return "friendsgiving";
  return "holiday-party";
}
