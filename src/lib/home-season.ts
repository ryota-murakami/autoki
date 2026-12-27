import { zonedCalendarDay } from "@/lib/occasions/dates";

/** US Eastern calendar. Thanksgiving is defined in this zone, not UTC. */
export const ENGLISH_HOME_TIME_ZONE = "America/New_York";

/** Tokyo calendar. Year-end and New Year cards follow Japan, not UTC. */
export const HOME_SEASON_TIME_ZONE = "Asia/Tokyo";

/**
 * Which seasonal card {@link HomePage} shows.
 *
 * `friendsgiving` is November through Thanksgiving on `/en`.
 * `year-end` is 忘年会, Holiday party, and 송년회 through December 20.
 * `new-year` is 新年会, New Year party, and 신년회 from December 21 through January.
 */
export type HomeSeason = "friendsgiving" | "year-end" | "new-year";

/** English homepage season. Same values as {@link HomeSeason}. */
export type EnglishHomeSeason = HomeSeason;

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
 * Year-end party window, matching the 忘年会 template end on December 20.
 *
 * {@link homeSeason} and {@link templateChipMonth} call this so the banner,
 * the chips, and the demo title flip on the same Tokyo morning.
 *
 * @param today - Calendar day in {@link HOME_SEASON_TIME_ZONE}.
 * @returns True from December 21 through January 31.
 */
export function newYearSeasonOpen(today: Date): boolean {
  const month = today.getMonth();
  // January is still 新年会. February hands the chips to 歓送迎会.
  if (month === 0) return true;
  return month === 11 && today.getDate() >= 21;
}

/**
 * Choose the homepage banner from the Tokyo calendar, with Friendsgiving on `/en`.
 *
 * {@link HomePage} receives this from the server page. The client must not
 * read the clock, or a request near midnight can hydrate a different card.
 * Friendsgiving still uses US Eastern, because Thanksgiving is a US date.
 *
 * @param now - Instant to place. The page passes `new Date()`; tests pass a fixed instant.
 * @param locale - Screen language. Only English can open Friendsgiving.
 * @returns The card for that morning.
 * @example
 * ```ts
 * homeSeason(new Date("2026-12-27T03:00:00.000Z"), "ja");
 * ```
 */
export function homeSeason(now: Date, locale: "ja" | "en" | "ko" = "ja"): HomeSeason {
  // English Friendsgiving is a US Eastern window, and it ends before December.
  if (locale === "en" && englishFriendsgivingOpen(now)) return "friendsgiving";
  const today = zonedCalendarDay(now, HOME_SEASON_TIME_ZONE);
  if (newYearSeasonOpen(today)) return "new-year";
  return "year-end";
}

/**
 * Choose the English homepage banner.
 *
 * {@link EnglishHomePage} calls this while rendering `/en`. Friendsgiving
 * runs from November 1 through Thanksgiving. After that the card follows
 * {@link homeSeason}: Holiday party through December 20, then New Year party.
 *
 * @param now - Instant to place. The page passes `new Date()`; tests pass a fixed instant.
 * @param timeZone - IANA zone for the Friendsgiving cutoff. Defaults to US Eastern.
 * @returns `friendsgiving`, `year-end`, or `new-year`.
 * @example
 * ```ts
 * englishHomeSeason(new Date("2026-11-26T17:00:00.000Z"));
 * ```
 */
export function englishHomeSeason(
  now: Date,
  timeZone = ENGLISH_HOME_TIME_ZONE,
): EnglishHomeSeason {
  if (englishFriendsgivingOpen(now, timeZone)) return "friendsgiving";
  return homeSeason(now, "ja");
}

/**
 * Whether the English Friendsgiving card is still the homepage lead.
 *
 * {@link englishHomeSeason} and the chip order call this. October is not
 * included here; chips open Friendsgiving in October on their own.
 *
 * @param now - Instant to place.
 * @param timeZone - IANA zone. Defaults to US Eastern.
 * @returns True from November 1 through Thanksgiving, inclusive.
 */
export function englishFriendsgivingOpen(
  now: Date,
  timeZone = ENGLISH_HOME_TIME_ZONE,
): boolean {
  const today = zonedCalendarDay(now, timeZone);
  if (today.getMonth() !== 10) return false;
  const thanksgiving = usThanksgiving(today.getFullYear());
  // Thanksgiving day itself still opens the Friendsgiving guide.
  return today.getDate() <= thanksgiving.getDate();
}
