import { differenceInCalendarDays } from "date-fns";

const WEEKDAY = ["日", "月", "火", "水", "木", "金", "土"] as const;

/**
 * How far ahead `/create?template=dosokai` will still open those January days.
 *
 * Same reach as 新年会. A visit in June can still prefill the next 正月.
 * February, just after 成人の日, is farther than this, so the form falls
 * back to the next Saturday afternoons.
 */
const DOSOKAI_HORIZON_DAYS = 200;

export type DosokaiDay = {
  iso: string;
  month: number;
  day: number;
  weekdayLabel: (typeof WEEKDAY)[number];
};

export type DosokaiCalendar = {
  /** January of this 年末年始. 2026-12-29 belongs with January 2027. */
  year: number;
  homecomingStart: DosokaiDay;
  newYearsDay: DosokaiDay;
  januarySecond: DosokaiDay;
  januaryThird: DosokaiDay;
  comingOfAge: DosokaiDay;
  longWeekendStart: DosokaiDay;
  longWeekendSunday: DosokaiDay;
};

export type DosokaiSeason = DosokaiCalendar & {
  /**
   * Days `/create?template=dosokai` fills for this calendar day.
   * Null when those days are already past, or the next 正月 is still far.
   */
  filledDays: DosokaiDay[] | null;
};

/**
 * January the 同窓会 guide should describe.
 *
 * The page calls this so a visit after 成人の日 does not keep that January's
 * dates. January through 成人の日 still belongs to this 年末年始. Any other
 * month looks ahead to the next one.
 *
 * @param today - Calendar day in the organizer's zone, not a UTC instant.
 * @returns This year on or before 成人の日, otherwise the next year.
 * @example
 * ```ts
 * dosokaiJanuaryYear(new Date(2026, 11, 16));
 * ```
 */
export function dosokaiJanuaryYear(today: Date): number {
  const year = today.getFullYear();
  const coming = secondMonday(year);
  // Through 成人の日, this January is still the reunion season.
  if (today.getMonth() === 0 && today.getDate() <= coming.getDate()) return year;
  return year + 1;
}

/**
 * Calendar facts for one 年末年始.
 *
 * The 同窓会 article calls this for the year from {@link dosokaiJanuaryYear}.
 * Weekdays come from `Date`, so 2028 does not keep 2027's Saturday list.
 * 2027-01-01 is a Friday, and the labels follow from that.
 *
 * @param year - Full year of the January to describe.
 * @returns 帰省の端、元日、1月2日・3日、成人の日、and the Saturday and Sunday before it.
 * @example
 * ```ts
 * dosokaiCalendar(2027).newYearsDay.weekdayLabel;
 * ```
 */
export function dosokaiCalendar(year: number): DosokaiCalendar {
  const comingOfAge = secondMonday(year);
  return {
    year,
    homecomingStart: toDay(new Date(year - 1, 11, 29)),
    newYearsDay: toDay(new Date(year, 0, 1)),
    januarySecond: toDay(new Date(year, 0, 2)),
    januaryThird: toDay(new Date(year, 0, 3)),
    comingOfAge: toDay(comingOfAge),
    longWeekendStart: toDay(addCalendarDays(comingOfAge, -2)),
    longWeekendSunday: toDay(addCalendarDays(comingOfAge, -1)),
  };
}

/**
 * Calendar plus the days `/create?template=dosokai` would fill on `today`.
 *
 * {@link dosokaiPresetIsos} and the Japanese guide both call this, so the
 * sentence and the form cannot name different days.
 *
 * @param today - Local midnight of the organizer's calendar day.
 * @returns The upcoming 年末年始, and the template days when they are close enough.
 * @example
 * ```ts
 * dosokaiSeasonOn(new Date(2026, 11, 16)).year;
 * ```
 */
export function dosokaiSeasonOn(today: Date): DosokaiSeason {
  const calendar = dosokaiCalendar(dosokaiJanuaryYear(today));
  return { ...calendar, filledDays: presetDays(calendar, today) };
}

/**
 * `yyyy-MM-dd` days the dosokai create template should pre-select.
 *
 * {@link resolveOccasionTemplate} calls this for `template=dosokai`. Null
 * means the caller should use the year-round Saturday plan instead.
 *
 * @param today - Local midnight of the organizer's calendar day.
 * @returns Up to four days, or null when none of them are a useful default.
 * @example
 * ```ts
 * dosokaiPresetIsos(new Date(2026, 11, 16));
 * ```
 */
export function dosokaiPresetIsos(today: Date): string[] | null {
  const filled = dosokaiSeasonOn(today).filledDays;
  if (!filled) return null;
  return filled.map((day) => day.iso);
}

/**
 * 成人の日: the second Monday of January.
 *
 * @param year - Full year.
 * @returns That Monday.
 */
function secondMonday(year: number): Date {
  const first = new Date(year, 0, 1);
  const delta = (1 - first.getDay() + 7) % 7;
  return new Date(year, 0, 1 + delta + 7);
}

function addCalendarDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * 1月2日、1月3日、and the Saturday and Sunday before 成人の日, when they
 * are still ahead and inside {@link DOSOKAI_HORIZON_DAYS}.
 *
 * @param calendar - Year the guide is describing.
 * @param today - Local midnight.
 * @returns Those days, or null when the form should not pretend to fill them.
 */
function presetDays(calendar: DosokaiCalendar, today: Date): DosokaiDay[] | null {
  const todayIso = toDay(today).iso;
  const upcoming = [
    calendar.januarySecond,
    calendar.januaryThird,
    calendar.longWeekendStart,
    calendar.longWeekendSunday,
  ].filter((day) => day.iso >= todayIso);
  // 成人の日 has passed, or today is already the Monday of the long weekend.
  if (upcoming.length === 0) return null;
  const first = upcoming[0];
  const anchor = new Date(
    Number(first.iso.slice(0, 4)),
    Number(first.iso.slice(5, 7)) - 1,
    Number(first.iso.slice(8, 10)),
  );
  // Next 正月 is still the right default only when it is close.
  if (differenceInCalendarDays(anchor, today) > DOSOKAI_HORIZON_DAYS) return null;
  return upcoming;
}

function toDay(date: Date): DosokaiDay {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const weekday = date.getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  return {
    iso: `${date.getFullYear()}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    month,
    day,
    weekdayLabel: WEEKDAY[weekday],
  };
}
