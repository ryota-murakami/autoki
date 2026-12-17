import { addDays, differenceInCalendarDays, format } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import type { Locale } from "@/lib/i18n/messages";
import type { SlotDurationMinutes } from "@/lib/slots";
import { dosokaiPresetIsos } from "@/lib/occasions/dosokai-dates";
import { getOccasion } from "@/lib/occasions/meta";
import type { DatePlan, Weekday } from "@/lib/occasions/types";

export type ResolvedOccasionTemplate = {
  id: string;
  formTitle: string;
  dateMode: "specific";
  specificDays: string[];
  timeStartMinutes: number;
  timeEndMinutes: number;
  slotDurationMinutes: SlotDurationMinutes;
};

/**
 * Calendar day in `timeZone`, as a local `Date` at midnight.
 *
 * {@link resolveOccasionTemplate} uses this so December Fridays are the
 * organizer's December, not the server's UTC date. `date-fns` then formats
 * that shifted clock the same way {@link formatSlotInTimezone} does.
 *
 * @param now - Instant to place, usually `new Date()` on the create form.
 * @param timeZone - IANA zone the event will be saved in.
 * @returns Local midnight of that zone's calendar day.
 */
export function zonedCalendarDay(now: Date, timeZone: string): Date {
  const zoned = toZonedTime(now, timeZone);
  return new Date(zoned.getFullYear(), zoned.getMonth(), zoned.getDate());
}

/**
 * Turn a use-case id into create-form defaults.
 *
 * The landing CTA links to `/create?template=`. {@link CreateEventForm}
 * calls this while rendering so the title, evenings, and candidate days
 * are filled in. Unknown ids return null and the normal empty form stays.
 *
 * @param id - `template` query value.
 * @param locale - UI language. The form title follows it.
 * @param now - Clock used to decide "upcoming".
 * @param timeZone - Zone whose calendar the days belong to.
 * @returns Prefill, or null when `id` is not a known occasion.
 * @example
 * ```ts
 * resolveOccasionTemplate("bonenkai", "ja", new Date("2026-10-20T12:00:00Z"), "Asia/Tokyo");
 * ```
 */
export function resolveOccasionTemplate(
  id: string,
  locale: Locale,
  now: Date,
  timeZone: string,
): ResolvedOccasionTemplate | null {
  // Japanese slug. Home chips stay on `reunion` (next Saturdays).
  if (id === "dosokai") return resolveDosokaiTemplate(now, timeZone);
  const occasion = getOccasion(id);
  if (!occasion) return null;

  // Prefer the page the visitor is reading. Another side covers a language
  // switch onto a template that exists in only one language, such as 한일 모임.
  const side = occasion[locale] ?? occasion.ja ?? occasion.en ?? occasion.ko;
  // Every catalog occasion has at least one language side.
  /* v8 ignore next */
  if (!side) return null;

  const today = zonedCalendarDay(now, timeZone);
  const specificDays = datesForPlan(side.dates, today);
  // Built-in plans always return at least one day.
  /* v8 ignore next */
  if (specificDays.length === 0) return null;

  return {
    id: occasion.id,
    formTitle: side.formTitle,
    dateMode: "specific",
    specificDays,
    timeStartMinutes: side.timeStartMinutes,
    timeEndMinutes: side.timeEndMinutes,
    slotDurationMinutes: side.slotDurationMinutes,
  };
}

/**
 * Candidate `yyyy-MM-dd` days for one {@link DatePlan}.
 *
 * Exported so tests can pin seasonal windows without going through titles.
 * The create form uses {@link resolveOccasionTemplate} instead.
 *
 * @param plan - Rule from the occasion catalog.
 * @param today - Local midnight of the organizer's calendar day.
 * @returns Sorted unique days, never empty for the built-in plans.
 */
export function datesForPlan(plan: DatePlan, today: Date): string[] {
  if (plan.kind === "next-dows") return nextDows(today, plan.dows, plan.count);
  if (plan.kind === "friendsgiving") return friendsgivingDays(today);
  return seasonDows(today, plan);
}

/**
 * 同窓会 form for `template=dosokai`.
 *
 * {@link resolveOccasionTemplate} calls this. Hours stay the Japanese
 * Saturday-afternoon defaults. The days are 1月2日、1月3日、and the
 * Saturday and Sunday before 成人の日, or the next Saturdays once that
 * 正月 is past or still far.
 *
 * @param now - Instant the create form is rendering.
 * @param timeZone - Zone whose calendar the days belong to.
 * @returns Prefill, or null if the catalog lost the Japanese side.
 */
function resolveDosokaiTemplate(now: Date, timeZone: string): ResolvedOccasionTemplate | null {
  const reunion = getOccasion("reunion");
  const side = reunion?.ja;
  // Japanese 同窓会 is always in the catalog.
  /* v8 ignore next */
  if (!reunion || !side) return null;
  const today = zonedCalendarDay(now, timeZone);
  const preset = dosokaiPresetIsos(today);
  // No January days in range: the year-round Saturday afternoons.
  const specificDays = preset ?? datesForPlan(side.dates, today);
  return {
    id: reunion.id,
    formTitle: side.formTitle,
    dateMode: "specific",
    specificDays,
    timeStartMinutes: side.timeStartMinutes,
    timeEndMinutes: side.timeEndMinutes,
    slotDurationMinutes: side.slotDurationMinutes,
  };
}

function nextDows(today: Date, dows: Weekday[], count: number): string[] {
  const wanted = new Set<number>(dows);
  const days: string[] = [];
  // A year of searching is enough for any weekly pattern.
  for (let offset = 0; offset < 370 && days.length < count; offset++) {
    const day = addDays(today, offset);
    if (!wanted.has(day.getDay())) continue;
    days.push(format(day, "yyyy-MM-dd"));
  }
  return days;
}

function seasonDows(
  today: Date,
  plan: Extract<DatePlan, { kind: "season-dows" }>,
): string[] {
  const wanted = new Set<number>(plan.dows);
  for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
    const start = new Date(year, plan.startMonth - 1, plan.startDay);
    let end = new Date(year, plan.endMonth - 1, plan.endDay);
    // A window such as late December through early January crosses New Year.
    if (end < start) end = new Date(year + 1, plan.endMonth - 1, plan.endDay);
    if (end < today) continue;

    const anchor = start > today ? start : today;
    // Next year's season is still the right default only when it is close.
    if (differenceInCalendarDays(anchor, today) > plan.horizonDays) break;

    const days: string[] = [];
    for (
      let day = anchor;
      day <= end && days.length < plan.limit;
      day = addDays(day, 1)
    ) {
      if (!wanted.has(day.getDay())) continue;
      days.push(format(day, "yyyy-MM-dd"));
    }
    if (days.length > 0) return days;
  }
  return nextDows(today, plan.fallback.dows, plan.fallback.count);
}

/**
 * Friday, Saturday, and Sunday before the fourth Thursday in November.
 *
 * Friendsgiving is usually that weekend, not Thanksgiving day itself.
 * Once fewer than two of those days are left, the next year is used.
 */
function friendsgivingDays(today: Date): string[] {
  for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
    const thanksgiving = nthWeekdayOfMonth(year, 10, 4, 4);
    const days = [-6, -5, -4]
      .map((offset) => addDays(thanksgiving, offset))
      .filter((day) => day >= today);
    if (days.length >= 2) return days.map((day) => format(day, "yyyy-MM-dd"));
    // This year or the next still has two of those weekend days ahead.
    /* v8 ignore start */
  }
  return nextDows(today, [5], 3);
}
/* v8 ignore stop */

/**
 * The n-th `weekday` in a month (month index 0–11, weekday 0–6).
 *
 * @param year - Full year.
 * @param monthIndex - 0 = January. November is 10, for Thanksgiving.
 * @param weekday - `Date.getDay()` value.
 * @param n - 1-based occurrence, such as 4 for the fourth Thursday.
 */
function nthWeekdayOfMonth(
  year: number,
  monthIndex: number,
  weekday: Weekday,
  n: number,
): Date {
  const first = new Date(year, monthIndex, 1);
  const delta = (weekday - first.getDay() + 7) % 7;
  return new Date(year, monthIndex, 1 + delta + (n - 1) * 7);
}
