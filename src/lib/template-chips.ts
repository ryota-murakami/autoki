import type { Locale } from "@/lib/i18n/messages";
import { createPath } from "@/lib/i18n/paths";
import { englishFriendsgivingOpen, HOME_SEASON_TIME_ZONE, newYearSeasonOpen } from "@/lib/home-season";
import { zonedCalendarDay } from "@/lib/occasions/dates";
import { getOccasion, OCCASIONS } from "@/lib/occasions/meta";

/** How many use-case chips a home or create screen shows. */
export const TEMPLATE_CHIP_LIMIT = 6;

/**
 * Calendar that picks the chip order.
 *
 * Home pages and the create form pass `new Date()` and leave this as
 * Tokyo, so a UTC server on the evening of the 31st still follows Japan.
 */
export const TEMPLATE_CHIP_TIME_ZONE = "Asia/Tokyo";

/** One chip: catalog id for `?template=`, and the label for that language. */
export type TemplateChip = {
  id: string;
  label: string;
};

/**
 * Which occasions lead each Tokyo month. Later ids fill in behind them.
 *
 * November and December 1–20 start with 忘年会 / Holiday party / 송년회.
 * December 21 through January starts with 新年会 where that language has it. February and
 * March start with 歓送迎会. April and May, and the summer months, start
 * with travel. September and October start with a reunion. Friendsgiving
 * is offered in October and November only, and only in English.
 * A language that lacks the first id uses the next id it does have.
 */
const MONTH_LEAD: Record<number, readonly string[]> = {
  1: ["shinnenkai", "family", "reunion", "nomikai", "meeting", "trip"],
  2: ["kansogeikai", "meeting", "nomikai", "reunion", "shinnenkai", "family"],
  3: ["kansogeikai", "meeting", "nomikai", "reunion", "shinnenkai", "family"],
  4: ["trip", "reunion", "family", "meeting", "nomikai", "kansogeikai"],
  5: ["trip", "reunion", "family", "meeting", "nomikai", "kansogeikai"],
  6: ["trip", "nomikai", "game-night", "reunion", "family", "meeting"],
  7: ["trip", "nomikai", "game-night", "reunion", "family", "meeting"],
  8: ["trip", "nomikai", "game-night", "reunion", "family", "meeting"],
  9: ["reunion", "meeting", "nomikai", "trip", "family", "bonenkai"],
  10: ["reunion", "friendsgiving", "meeting", "nomikai", "family", "trip"],
  11: ["bonenkai", "friendsgiving", "nomikai", "family", "reunion", "meeting", "shinnenkai"],
  12: ["bonenkai", "nomikai", "family", "reunion", "meeting", "shinnenkai"],
};

/**
 * Occasions that may fill a month whose lead list is shorter than
 * {@link TEMPLATE_CHIP_LIMIT}. Order here is the tie-break, not the
 * seasonal order. Friendsgiving stays out so December does not offer it.
 */
const CHIP_POOL: Record<Locale, readonly string[]> = {
  ja: ["bonenkai", "shinnenkai", "kansogeikai", "nomikai", "meeting", "reunion", "trip", "family"],
  en: ["bonenkai", "meeting", "reunion", "family", "trip", "club", "book-club", "game-night"],
  ko: ["bonenkai", "shinnenkai", "reunion", "club", "family", "trip", "hanil"],
};

/**
 * Tokyo month for the chip order, 1 through 12.
 *
 * {@link templateQuickStart} calls this. Tests pass a fixed instant so the
 * December-to-January switch does not depend on the machine clock.
 *
 * @param now - Instant to place.
 * @param timeZone - IANA zone. Defaults to {@link TEMPLATE_CHIP_TIME_ZONE}.
 * @returns Calendar month in that zone.
 * @example
 * ```ts
 * templateChipMonth(new Date("2026-12-31T15:00:00.000Z"));
 * ```
 */
export function templateChipMonth(now: Date, timeZone = TEMPLATE_CHIP_TIME_ZONE): number {
  const today = zonedCalendarDay(now, timeZone);
  // December 21 already plans January. The year-end Friday window ended on the 20th.
  if (timeZone === HOME_SEASON_TIME_ZONE && newYearSeasonOpen(today) && today.getMonth() === 11) {
    return 1;
  }
  return today.getMonth() + 1;
}

/**
 * Use-case chips for one language, ordered for the season in `timeZone`.
 *
 * The home pages and {@link CreateEventForm} call this. Only occasions
 * that have a page in `locale` are returned, at most {@link TEMPLATE_CHIP_LIMIT}.
 * The id is the `template` query ({@link resolveOccasionTemplate}), not the
 * localized slug, so English "Holiday party" still links `template=bonenkai`.
 *
 * @param locale - Screen language.
 * @param now - Instant that selects the month.
 * @param timeZone - Calendar zone. Production uses Asia/Tokyo.
 * @returns Four to six chips. Empty only when that language has no occasions.
 * @example
 * ```ts
 * templateQuickStart("ja", new Date("2026-11-20T03:00:00.000Z"));
 * ```
 */
export function templateQuickStart(
  locale: Locale,
  now: Date,
  timeZone = TEMPLATE_CHIP_TIME_ZONE,
): TemplateChip[] {
  const month = templateChipMonth(now, timeZone);
  const listed = MONTH_LEAD[month];
  // The chip calendar is months 1–12, and each of those has a lead list.
  /* v8 ignore next */
  const lead = listed ?? [];
  const ids: string[] = [];
  // October can still offer it. The morning after Thanksgiving, it is over.
  const friendsgivingOpen = month === 10 || englishFriendsgivingOpen(now);

  const consider = (id: string) => {
    if (id === "friendsgiving" && !friendsgivingOpen) return;
    // December 21 already plans January. A 忘年会 chip would name the wrong party.
    if (id === "bonenkai" && newYearSeasonOpen(zonedCalendarDay(now, timeZone))) return;
    if (ids.length >= TEMPLATE_CHIP_LIMIT) return;
    if (ids.includes(id)) return;
    const side = getOccasion(id)?.[locale];
    // This language has no page, so the chip would 404 or open a blank form.
    if (!side) return;
    ids.push(id);
  };

  // Seasonal ids first. A missing translation is skipped, not replaced by a slug.
  for (const id of lead) consider(id);
  // Everyday occasions fill the row when the season list is shorter than six.
  for (const id of CHIP_POOL[locale]) consider(id);
  // Every locale pool already names at least four occasions, so this refill does not run.
  /* v8 ignore start */
  if (ids.length < 4) {
    for (const occasion of OCCASIONS) consider(occasion.id);
  }
  /* v8 ignore stop */

  return ids.flatMap((id) => {
    const side = getOccasion(id)?.[locale];
    // consider() already skipped an occasion this language does not have.
    /* v8 ignore next */
    if (!side) return [];
    return [{ id, label: side.label }];
  });
}

/**
 * Occasion ids for the home footer and the use-case index, in season order.
 *
 * {@link SiteFooter} and {@link OccasionIndexView} call this so December
 * does not keep Friendsgiving near the top. The chip row uses the same
 * month leads, then this list continues with every remaining page.
 * Friendsgiving stays last unless October or Thanksgiving is still open.
 *
 * @param locale - Screen language. Occasions without a page in that language are omitted.
 * @param now - Instant that selects the month.
 * @param timeZone - Calendar zone. Production uses Asia/Tokyo.
 * @returns Catalog ids that have a page in `locale`.
 * @example
 * ```ts
 * orderedOccasionIds("en", new Date("2026-12-20T03:00:00.000Z"));
 * ```
 */
export function orderedOccasionIds(
  locale: Locale,
  now: Date,
  timeZone = TEMPLATE_CHIP_TIME_ZONE,
): string[] {
  const month = templateChipMonth(now, timeZone);
  const listed = MONTH_LEAD[month];
  // The chip calendar is months 1–12, and each of those has a lead list.
  /* v8 ignore next */
  const lead = listed ?? [];
  const ids: string[] = [];
  const friendsgivingOpen = month === 10 || englishFriendsgivingOpen(now);

  const consider = (id: string) => {
    if (id === "friendsgiving" && !friendsgivingOpen) return;
    if (ids.includes(id)) return;
    const side = getOccasion(id)?.[locale];
    if (!side) return;
    ids.push(id);
  };

  for (const id of lead) consider(id);
  for (const id of CHIP_POOL[locale]) consider(id);
  for (const occasion of OCCASIONS) consider(occasion.id);
  // After the season closes, the page stays, at the end of the list.
  if (!friendsgivingOpen && getOccasion("friendsgiving")?.[locale]) {
    ids.push("friendsgiving");
  }
  // Christmas weekends end with the year-end window. Keep the page, last.
  if (christmasClosed(now) && getOccasion("christmas")?.[locale]) {
    const at = ids.indexOf("christmas");
    if (at >= 0) ids.splice(at, 1);
    ids.push("christmas");
  }
  return ids;
}

/**
 * Occasion ids for the home footer.
 *
 * {@link SiteFooter} calls this. Finished Friendsgiving and Christmas pages
 * stay on the use-case index and leave the shorter home list.
 *
 * @param locale - Screen language.
 * @param now - Instant that selects the month.
 * @param timeZone - Calendar zone. Production uses Asia/Tokyo.
 * @returns Catalog ids for the footer, in season order.
 */
export function footerOccasionIds(
  locale: Locale,
  now: Date,
  timeZone = TEMPLATE_CHIP_TIME_ZONE,
): string[] {
  return orderedOccasionIds(locale, now, timeZone).filter((id) => {
    if (id === "friendsgiving" && !(templateChipMonth(now, timeZone) === 10 || englishFriendsgivingOpen(now))) {
      return false;
    }
    if (id === "christmas" && christmasClosed(now)) return false;
    // The home footer is short. The year-end guide stays on the index.
    if (id === "bonenkai" && newYearSeasonOpen(zonedCalendarDay(now, timeZone))) return false;
    return true;
  });
}

/** Christmas template weekends are over after December 25, and stay over in January. */
function christmasClosed(now: Date): boolean {
  const today = zonedCalendarDay(now, TEMPLATE_CHIP_TIME_ZONE);
  return today.getMonth() === 0 || (today.getMonth() === 11 && today.getDate() > 25);
}

/**
 * Create URL for one chip.
 *
 * Home chips call this with an empty search. The create form passes the
 * current query so `internal=1` and a city-pair `tz` survive. `from` and
 * `title` are removed so a copied event does not fight the template title.
 *
 * @param locale - Screen language. Picks `/create`, `/en/create`, or `/ko/create`.
 * @param templateId - Catalog id such as `bonenkai`.
 * @param search - Current query, with or without `?`.
 * @returns Path plus query. `template` is always set.
 * @example
 * ```ts
 * templateChipHref("en", "bonenkai", "internal=1");
 * ```
 */
export function templateChipHref(locale: Locale, templateId: string, search = ""): string {
  const params = new URLSearchParams(search.replace(/^\?/, ""));
  params.delete("from");
  params.delete("title");
  params.set("template", templateId);
  return `${createPath(locale)}?${params.toString()}`;
}
