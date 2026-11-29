/**
 * IANA clock math for the meeting planner.
 *
 * Pair pages already format offsets through date-fns-tz. This module talks
 * to {@link Intl.DateTimeFormat} directly so a daylight-saving fold or gap
 * is the runtime's zone data, not a table of hours. The planner grid and
 * its tests call these helpers.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local 09:00 inclusive. The planner treats this as the start of a workday. */
export const WORK_START_MINUTES = 9 * 60;

/** Local 18:00 exclusive. An 18:00 column is after the workday. */
export const WORK_END_MINUTES = 18 * 60;

/**
 * How far past the chosen date a clock change still earns a note.
 *
 * The note is about a meeting the visitor is scheduling now, so a change
 * months away stays off the page. Fourteen calendar days matches "about
 * two weeks" and still includes a change on the morning of the 14th day.
 */
export const DST_LOOKAHEAD_DAYS = 14;

export type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export type OffsetChange = {
  at: Date;
  previousOffsetMinutes: number;
  nextOffsetMinutes: number;
};

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatters.get(timeZone);
  if (cached) return cached;
  const created = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  formatters.set(timeZone, created);
  return created;
}

/**
 * Zero-pad a non-negative integer to two digits.
 *
 * Clock labels and `YYYY-MM-DD` both call this.
 *
 * @param value - Hour, minute, month, or day.
 * @returns Two characters, such as `09`.
 * @example
 * ```ts
 * pad2(9);
 * ```
 */
export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Build a `YYYY-MM-DD` string from calendar parts.
 *
 * @param year - Full year.
 * @param month - Month from 1.
 * @param day - Day of month from 1.
 * @returns The ISO calendar date.
 * @example
 * ```ts
 * formatYmd(2026, 10, 25);
 * ```
 */
export function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Format minutes-from-midnight as `HH:mm`.
 *
 * @param minutes - 0–1439. Values outside that range wrap.
 * @returns Zero-padded clock.
 * @example
 * ```ts
 * clockFromMinutes(9 * 60);
 * ```
 */
export function clockFromMinutes(minutes: number): string {
  const normalized = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`;
}

/**
 * Wall-clock parts of one instant in an IANA zone.
 *
 * Some engines report midnight as hour 24 on the previous date. That case
 * rolls forward a civil day so later offset math does not land 24 hours off.
 *
 * @param timeZone - IANA zone.
 * @param instant - Absolute time.
 * @returns Year, month, day, and time in that zone.
 * @example
 * ```ts
 * zonedParts("Europe/London", new Date("2026-10-25T01:30:00Z"));
 * ```
 */
export function zonedParts(timeZone: string, instant: Date): ZonedParts {
  const bag: Record<string, string> = {};
  for (const part of formatter(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  let year = Number(bag.year);
  let month = Number(bag.month);
  let day = Number(bag.day);
  let hour = Number(bag.hour);
  // Node 22 hourCycle h23 reports local midnight as hour 0, never 24.
  /* v8 ignore next 7 */
  if (hour === 24) {
    hour = 0;
    const next = new Date(Date.UTC(year, month - 1, day) + DAY_MS);
    year = next.getUTCFullYear();
    month = next.getUTCMonth() + 1;
    day = next.getUTCDate();
  }
  return {
    year,
    month,
    day,
    hour,
    minute: Number(bag.minute),
    second: Number(bag.second),
  };
}

/**
 * `YYYY-MM-DD` in one zone.
 *
 * @param timeZone - IANA zone.
 * @param instant - Absolute time.
 * @returns The civil date there.
 * @example
 * ```ts
 * localYmd("Asia/Tokyo", new Date("2026-10-22T15:00:00Z"));
 * ```
 */
export function localYmd(timeZone: string, instant: Date): string {
  const parts = zonedParts(timeZone, instant);
  return formatYmd(parts.year, parts.month, parts.day);
}

/**
 * Minutes east of UTC at one instant.
 *
 * East is positive. The value comes from comparing the zone's wall clock
 * with the instant, so a repeated hour on a fall-back day keeps the offset
 * that is actually in force.
 *
 * @param timeZone - IANA zone.
 * @param instant - Absolute time.
 * @returns Offset minutes.
 * @example
 * ```ts
 * offsetMinutes("Europe/London", new Date("2026-10-25T00:30:00Z"));
 * ```
 */
export function offsetMinutes(timeZone: string, instant: Date): number {
  const parts = zonedParts(timeZone, instant);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/**
 * Whole civil days `toYmd` is ahead of `fromYmd`.
 *
 * The grid uses this to mark "next day" without asking a zone.
 *
 * @param fromYmd - Earlier calendar date, `YYYY-MM-DD`.
 * @param toYmd - Other calendar date.
 * @returns Signed day count.
 * @example
 * ```ts
 * calendarDayDiff("2026-10-25", "2026-10-26");
 * ```
 */
export function calendarDayDiff(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split("-").map(Number);
  const [ty, tm, td] = toYmd.split("-").map(Number);
  const fromUtc = Date.UTC(fy, (fm ?? 1) - 1, fd ?? 1);
  const toUtc = Date.UTC(ty, (tm ?? 1) - 1, td ?? 1);
  return Math.round((toUtc - fromUtc) / DAY_MS);
}

/**
 * Add calendar days to a `YYYY-MM-DD` date.
 *
 * The lookahead for a DST note calls this. It does not apply a timezone.
 *
 * @param ymd - Start date.
 * @param days - Days to add. May be negative.
 * @returns The shifted date.
 * @example
 * ```ts
 * addCalendarDays("2026-10-11", 14);
 * ```
 */
export function addCalendarDays(ymd: string, days: number): string {
  const [year, month, day] = ymd.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, (month ?? 1) - 1, (day ?? 1) + days));
  return formatYmd(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

/**
 * Today's civil date in a zone.
 *
 * The planner uses the anchor city's "today" when the URL has no `date`.
 *
 * @param timeZone - IANA zone.
 * @param now - Instant to treat as now. Tests pass a fixed value.
 * @returns `YYYY-MM-DD`.
 * @example
 * ```ts
 * todayInTimeZone("Asia/Tokyo", new Date("2026-10-22T15:00:00Z"));
 * ```
 */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  return localYmd(timeZone, now);
}

/**
 * Whether local minutes sit inside 09:00–18:00.
 *
 * A half-hour zone can be 09:30. The check is minutes, not the hour number.
 *
 * @param minutes - Minutes from local midnight.
 * @returns True when the clock is inside the workday.
 * @example
 * ```ts
 * isWorkingMinutes(9 * 60 + 30);
 * ```
 */
export function isWorkingMinutes(minutes: number): boolean {
  return minutes >= WORK_START_MINUTES && minutes < WORK_END_MINUTES;
}

/**
 * First instant whose civil date in `timeZone` is `ymd`.
 *
 * That instant is local midnight, including when midnight falls on a
 * half-hour offset. The grid walks forward from here.
 *
 * @param timeZone - IANA zone.
 * @param ymd - Civil date to start.
 * @returns Local midnight as an absolute instant.
 * @example
 * ```ts
 * startOfLocalDay("Europe/London", "2026-10-25");
 * ```
 */
export function startOfLocalDay(timeZone: string, ymd: string): Date {
  const [year, month, day] = ymd.split("-").map(Number);
  let lo = Date.UTC(year, (month ?? 1) - 1, (day ?? 1) - 1, 0, 0, 0);
  let hi = Date.UTC(year, (month ?? 1) - 1, (day ?? 1) + 1, 0, 0, 0);
  // No IANA offset is ±24h, so local midnight is already inside the two-day window.
  /* v8 ignore next 6 */
  for (let attempt = 0; attempt < 3 && localYmd(timeZone, new Date(lo)) >= ymd; attempt += 1) {
    lo -= DAY_MS;
  }
  for (let attempt = 0; attempt < 3 && localYmd(timeZone, new Date(hi)) < ymd; attempt += 1) {
    hi += DAY_MS;
  }
  while (hi - lo > 1) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (localYmd(timeZone, new Date(mid)) < ymd) lo = mid;
    else hi = mid;
  }
  return new Date(hi);
}

/**
 * One real hour at a time across a civil day in the anchor zone.
 *
 * A fall-back day returns 25 instants and a spring-forward day returns 23,
 * because those are the hours that exist. Columns stay one hour of UTC apart
 * so every city in a column is the same moment.
 *
 * @param timeZone - Anchor IANA zone.
 * @param ymd - Civil date in that zone.
 * @returns Instants from local midnight until the next civil date.
 * @example
 * ```ts
 * localDayInstants("Europe/London", "2026-10-25");
 * ```
 */
export function localDayInstants(timeZone: string, ymd: string): Date[] {
  const start = startOfLocalDay(timeZone, ymd);
  const instants: Date[] = [];
  for (let time = start.getTime(); instants.length < 30; time += 60 * 60 * 1000) {
    if (localYmd(timeZone, new Date(time)) !== ymd) break;
    instants.push(new Date(time));
  }
  return instants;
}

/**
 * Next instant a zone's UTC offset changes, or null inside the window.
 *
 * The scan is daily, then a binary search to the millisecond. Southern and
 * northern transitions use the same path. `from` is exclusive.
 *
 * @param timeZone - IANA zone.
 * @param from - Exclusive lower bound.
 * @param until - Inclusive end.
 * @returns The transition, or null when the offset stays put.
 * @example
 * ```ts
 * nextOffsetChange(
 *   "Europe/London",
 *   new Date("2026-10-20T00:00:00Z"),
 *   new Date("2026-10-26T00:00:00Z"),
 * );
 * ```
 */
export function nextOffsetChange(
  timeZone: string,
  from: Date,
  until: Date,
): OffsetChange | null {
  const startOffset = offsetMinutes(timeZone, from);
  let prevTime = from.getTime();

  for (let probe = from.getTime() + DAY_MS; probe <= until.getTime() + DAY_MS; probe += DAY_MS) {
    const capped = Math.min(probe, until.getTime());
    const off = offsetMinutes(timeZone, new Date(capped));
    if (off !== startOffset) {
      let lo = prevTime;
      let hi = capped;
      // First millisecond that already uses the new offset.
      while (hi - lo > 1) {
        const mid = lo + Math.floor((hi - lo) / 2);
        if (offsetMinutes(timeZone, new Date(mid)) === startOffset) lo = mid;
        else hi = mid;
      }
      return {
        at: new Date(hi),
        previousOffsetMinutes: startOffset,
        nextOffsetMinutes: offsetMinutes(timeZone, new Date(hi + 60_000)),
      };
    }
    if (capped === until.getTime()) break;
    prevTime = capped;
  }

  return null;
}

/**
 * Clock change for a city on the chosen date or within the next two weeks.
 *
 * The window runs through the end of the 14th calendar day in that city,
 * so a 01:00 change on that last morning is still included.
 *
 * @param timeZone - IANA zone.
 * @param ymd - Chosen civil date.
 * @returns The change, or null when the offset is stable through the window.
 * @example
 * ```ts
 * dstChangeWithinLookahead("Europe/London", "2026-10-20");
 * ```
 */
export function dstChangeWithinLookahead(timeZone: string, ymd: string): OffsetChange | null {
  const from = startOfLocalDay(timeZone, ymd);
  const lastDay = addCalendarDays(ymd, DST_LOOKAHEAD_DAYS);
  const until = new Date(startOfLocalDay(timeZone, addCalendarDays(lastDay, 1)).getTime() - 1);
  // One millisecond before midnight includes a change that lands on midnight itself.
  return nextOffsetChange(timeZone, new Date(from.getTime() - 1), until);
}
