/**
 * Monday-start pages for a long answer grid or results heatmap.
 *
 * A range of about two weeks stays one table. Longer ranges (the 100-day
 * 1on1 poll) mount one calendar week so the phone is not a 100-column scroll.
 * {@link AvailabilityAnswerForm} and {@link ResultsPageClient} call this.
 */

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Organizer day count at which the grid starts paging. 14 stays one table. */
export const SLOT_WEEK_MIN_DAYS = 15;

/**
 * Untouched labels kept as a sentence. A longer list on a paged event
 * becomes a count so the saved screen is not 1,000 clocks.
 */
export const UNTOUCHED_LIST_MAX = 8;

export type SlotWeekPage = {
  /** Monday `yyyy-MM-dd`. Stable when the viewer timezone changes the edges. */
  id: string;
  /** First day in this page that has a slot. */
  start: string;
  /** Last day in this page that has a slot. */
  end: string;
  days: string[];
};

/**
 * Distinct organizer calendar days in slot keys.
 *
 * The share page and the results page call this to decide paging. A key
 * that is not `yyyy-MM-dd…` does not count.
 *
 * @param slotKeys - Organizer slot keys such as `2026-12-11T07:00`.
 * @returns How many different days the keys name.
 * @example
 * ```ts
 * countOrganizerDays(["2026-12-11T07:00", "2026-12-11T08:00"]);
 * ```
 */
export function countOrganizerDays(slotKeys: readonly string[]): number {
  const days = new Set<string>();
  for (const key of slotKeys) {
    const day = key.slice(0, 10);
    // A legacy or empty key must not open a blank week.
    if (!DAY.test(day)) continue;
    days.add(day);
  }
  return days.size;
}

/**
 * True when the answer grid and the heatmap should show one week at a time.
 *
 * Fourteen organizer days stay the current full table, including a viewer
 * timezone that spills one extra column. Fifteen or more page.
 *
 * @param dayCount - {@link countOrganizerDays}.
 * @returns Whether to build week pages.
 * @example
 * ```ts
 * shouldPageByWeek(14);
 * ```
 */
export function shouldPageByWeek(dayCount: number): boolean {
  return dayCount >= SLOT_WEEK_MIN_DAYS;
}

/**
 * True when the untouched-candidate sentence should be a count.
 *
 * {@link BestSlotCalendarList} calls this for a long poll. A two-week event
 * still lists every untouched clock.
 *
 * @param dayCount - Organizer days on the event.
 * @param untouchedCount - Slots nobody marked yes, maybe, or no.
 * @returns Whether to skip the joined clock list.
 * @example
 * ```ts
 * shouldSummarizeUntouched(100, 1698);
 * ```
 */
export function shouldSummarizeUntouched(dayCount: number, untouchedCount: number): boolean {
  return shouldPageByWeek(dayCount) && untouchedCount > UNTOUCHED_LIST_MAX;
}

/**
 * Monday of the calendar week that contains `isoDate`, as `yyyy-MM-dd`.
 *
 * Week pages use this as their id. Sunday belongs to the Monday six days
 * earlier. A value Date would roll, such as `2026-02-31`, returns null.
 *
 * @param isoDate - `yyyy-MM-dd`.
 * @returns That week's Monday, or null when `isoDate` is not a real day.
 * @example
 * ```ts
 * mondayOfCalendarDay("2026-12-11");
 * ```
 */
export function mondayOfCalendarDay(isoDate: string): string | null {
  const match = DAY.exec(isoDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC rolls 2026-02-31 into March. That must not become a week.
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  const weekday = date.getUTCDay();
  // Sunday is 0. The week starts on Monday, so Sunday steps back six days.
  const delta = weekday === 0 ? -6 : 1 - weekday;
  date.setUTCDate(date.getUTCDate() + delta);
  const mondayYear = date.getUTCFullYear();
  const mondayMonth = String(date.getUTCMonth() + 1).padStart(2, "0");
  const mondayDay = String(date.getUTCDate()).padStart(2, "0");
  return `${mondayYear}-${mondayMonth}-${mondayDay}`;
}

/**
 * Group viewer days into Monday weeks, in order, skipping empty weeks.
 *
 * Days with no slot are omitted, so the first page of a Friday start is
 * Friday–Sunday. Duplicate days collapse. Invalid strings are dropped.
 *
 * @param days - Viewer `yyyy-MM-dd` values, any order.
 * @returns One page per week that contains a day.
 * @example
 * ```ts
 * buildSlotWeekPages(["2026-12-11", "2026-12-14"]);
 * ```
 */
export function buildSlotWeekPages(days: readonly string[]): SlotWeekPage[] {
  const grouped = new Map<string, string[]>();
  for (const day of days) {
    const id = mondayOfCalendarDay(day);
    if (!id) continue;
    const list = grouped.get(id);
    if (list) {
      // The same viewer day can arrive twice when two clocks share it.
      if (!list.includes(day)) list.push(day);
    } else {
      grouped.set(id, [day]);
    }
  }

  const pages: SlotWeekPage[] = [];
  for (const [id, weekDays] of grouped) {
    weekDays.sort();
    const start = weekDays[0];
    const end = weekDays[weekDays.length - 1];
    pages.push({ id, start, end, days: weekDays });
  }
  pages.sort((left, right) => left.id.localeCompare(right.id));
  return pages;
}

/**
 * Page to show, or null when there is nothing to page.
 *
 * A missing or unknown id stays on the first page so a timezone change
 * cannot point the select at a week that no longer exists.
 *
 * @param pages - {@link buildSlotWeekPages}.
 * @param weekId - Selected Monday, or null before the first move.
 * @returns The matching page, the first page, or null when `pages` is empty.
 * @example
 * ```ts
 * activeSlotWeek(pages, null);
 * ```
 */
export function activeSlotWeek(
  pages: readonly SlotWeekPage[],
  weekId: string | null,
): SlotWeekPage | null {
  const first = pages[0];
  if (!first) return null;
  if (!weekId) return first;
  for (const page of pages) {
    if (page.id === weekId) return page;
  }
  return first;
}

/**
 * Monday id of the page that contains `viewerDate`.
 *
 * The results card calls this when someone asks to see the week of a
 * recommended slot.
 *
 * @param pages - Built week pages.
 * @param viewerDate - Viewer `yyyy-MM-dd` of that slot.
 * @returns The page id, or null when the date is not in any page.
 * @example
 * ```ts
 * weekIdForViewerDate(pages, "2026-12-18");
 * ```
 */
export function weekIdForViewerDate(
  pages: readonly SlotWeekPage[],
  viewerDate: string,
): string | null {
  for (const page of pages) {
    if (page.days.includes(viewerDate)) return page.id;
  }
  return null;
}

/**
 * Slots whose viewer day is on `page`.
 *
 * Pass null to keep every slot. The short-event path uses that so the
 * grid receives the same array it had before paging existed.
 *
 * @param slots - Display rows.
 * @param page - Active week, or null to keep `slots`.
 * @returns `slots` unchanged, or the rows on that week.
 * @example
 * ```ts
 * slotsInWeek(slots, page);
 * ```
 */
export function slotsInWeek<T extends { viewerDate: string }>(
  slots: readonly T[],
  page: SlotWeekPage | null,
): readonly T[] {
  if (!page) return slots;
  const days = new Set(page.days);
  return slots.filter((slot) => days.has(slot.viewerDate));
}

/**
 * Visible rows for the current week control.
 *
 * Fewer than two pages means the caller asked not to page, or the range
 * fits one week. The original array is returned so a short grid does not
 * re-render from a copied list.
 *
 * @param slots - Every display row.
 * @param pages - Empty when paging is off.
 * @param weekId - Selected Monday, or null for the first page.
 * @returns The active page (null when paging is off) and the rows to mount.
 * @example
 * ```ts
 * visibleWeekSlots(slots, pages, null);
 * ```
 */
export function visibleWeekSlots<T extends { viewerDate: string }>(
  slots: readonly T[],
  pages: readonly SlotWeekPage[],
  weekId: string | null,
): { active: SlotWeekPage | null; slots: readonly T[] } {
  if (pages.length < 2) return { active: null, slots };
  const active = activeSlotWeek(pages, weekId);
  return { active, slots: slotsInWeek(slots, active) };
}
