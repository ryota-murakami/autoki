import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import type { CityPair } from "@/lib/time-diff/pairs";

const DAY_MS = 24 * 60 * 60 * 1000;
const HORIZON_DAYS = 400;

export type DiffChange = {
  at: Date;
  /** Which city's clock moved. */
  city: "a" | "b";
  previousDiffMinutes: number;
  nextDiffMinutes: number;
  previousOffsetMinutes: number;
  nextOffsetMinutes: number;
};

export type HourRow = {
  aMinutes: number;
  bMinutes: number;
  bDayOffset: number;
  core: boolean;
  practical: boolean;
};

export type MeetingRange = {
  aStartMinutes: number;
  aEndMinutes: number;
  bStartMinutes: number;
  bEndMinutes: number;
  bDayOffset: number;
};

export type PairFacts = {
  pair: CityPair;
  at: Date;
  offsetA: number;
  offsetB: number;
  /** Minutes city B is ahead of city A. Negative means B is behind. */
  diffMinutes: number;
  changes: DiffChange[];
  aObservesDst: boolean;
  bObservesDst: boolean;
  hours: HourRow[];
  core: MeetingRange[];
  practical: MeetingRange[];
};

/**
 * Minutes east of UTC for an IANA zone at one instant.
 *
 * Uses {@link formatInTimeZone} rather than `getTimezoneOffset`. In
 * date-fns-tz 3.2, `getTimezoneOffset` reports US Eastern as UTC−4 from
 * 02:00 UTC on the spring-forward day, hours before the real 07:00 UTC
 * change. The formatted offset matches `Intl`.
 *
 * @param timeZone - IANA zone.
 * @param instant - Absolute time. Defaults to now.
 * @returns Offset minutes. East of UTC is positive.
 * @example
 * ```ts
 * offsetMinutes("Asia/Tokyo", new Date("2026-01-15T00:00:00Z"));
 * ```
 */
export function offsetMinutes(timeZone: string, instant: Date = new Date()): number {
  const label = formatInTimeZone(instant, timeZone, "XXX");
  if (label === "Z") return 0;
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(label);
  // Intl XXX offsets are Z or ±HH:mm for every zone it accepts.
  /* v8 ignore next 3 */
  if (!match) {
    throw new Error(`Unrecognized offset ${label} for ${timeZone}`);
  }
  const sign = match[1] === "+" ? 1 : -1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

/**
 * Next instant a zone's UTC offset changes, or null when it stays fixed.
 *
 * Pair pages use this to explain daylight saving instead of hardcoding
 * "March" and "November". The scan is daily, then a binary search to the
 * second, so southern-hemisphere zones are handled the same way.
 *
 * @param timeZone - IANA zone.
 * @param from - Exclusive lower bound (the change must be after this).
 * @param until - Inclusive search horizon.
 * @returns The transition, or null when the offset is stable through `until`.
 * @example
 * ```ts
 * nextOffsetChange("America/New_York", new Date("2026-01-15T00:00:00Z"), new Date("2026-12-31T00:00:00Z"));
 * ```
 */
export function nextOffsetChange(
  timeZone: string,
  from: Date,
  until: Date,
): { at: Date; previousOffsetMinutes: number; nextOffsetMinutes: number } | null {
  const startOffset = offsetMinutes(timeZone, from);
  let prevTime = from.getTime();

  for (let probe = from.getTime() + DAY_MS; probe <= until.getTime() + DAY_MS; probe += DAY_MS) {
    const capped = Math.min(probe, until.getTime());
    const off = offsetMinutes(timeZone, new Date(capped));
    if (off !== startOffset) {
      let lo = prevTime;
      let hi = capped;
      // Narrow to the first millisecond that already uses the new offset.
      while (hi - lo > 1) {
        const mid = lo + Math.floor((hi - lo) / 2);
        if (offsetMinutes(timeZone, new Date(mid)) === startOffset) lo = mid;
        else hi = mid;
      }
      const at = new Date(hi);
      return {
        at,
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
 * Build DST-aware facts for one city pair at one instant.
 *
 * Called while statically rendering `/jisa/[slug]` and from unit tests.
 * Business-hour overlap treats 09:00–18:00 local as the core window and
 * 07:00–22:00 as the practical compromise when core hours do not meet.
 *
 * @param pair - Catalog pair. City A is the left column of the 24h table.
 * @param at - Instant used for "current" offsets and the comparison day.
 * @returns Offsets, upcoming difference changes, the 24h table, and meeting ranges.
 * @example
 * ```ts
 * computePairFacts(getPair("tokyo-new-york")!, new Date("2026-01-15T00:00:00Z"));
 * ```
 */
export function computePairFacts(pair: CityPair, at: Date): PairFacts {
  const until = new Date(at.getTime() + HORIZON_DAYS * DAY_MS);
  const offsetA = offsetMinutes(pair.a.timeZone, at);
  const offsetB = offsetMinutes(pair.b.timeZone, at);
  const hours = buildHourTable(pair, at);
  const changes = upcomingDiffChanges(pair, at, until, 3);

  return {
    pair,
    at,
    offsetA,
    offsetB,
    diffMinutes: offsetB - offsetA,
    changes,
    aObservesDst: nextOffsetChange(pair.a.timeZone, at, until) !== null,
    bObservesDst: nextOffsetChange(pair.b.timeZone, at, until) !== null,
    hours,
    core: groupHours(hours, (row) => row.core),
    practical: groupHours(hours, (row) => row.practical),
  };
}

/**
 * Upcoming moments when the gap between the two cities changes.
 *
 * A change on only one side moves the difference. Pages quote the first
 * few of these so "when DST starts" is a date, not a season name.
 *
 * @param pair - City pair.
 * @param from - Search start.
 * @param until - Search end.
 * @param limit - Maximum transitions to return.
 * @returns Chronological difference changes inside the horizon.
 * @example
 * ```ts
 * upcomingDiffChanges(pair, from, until, 2);
 * ```
 */
export function upcomingDiffChanges(
  pair: CityPair,
  from: Date,
  until: Date,
  limit: number,
): DiffChange[] {
  const changes: DiffChange[] = [];
  let cursor = from;

  while (changes.length < limit) {
    const nextA = nextOffsetChange(pair.a.timeZone, cursor, until);
    const nextB = nextOffsetChange(pair.b.timeZone, cursor, until);
    if (!nextA && !nextB) break;

    const onlyA = nextA !== null && nextB === null;
    const aEarlier =
      nextA !== null && nextB !== null && nextA.at.getTime() <= nextB.at.getTime();
    const useA = onlyA || aEarlier;
    const chosen = useA ? nextA : nextB;
    // One of nextA or nextB is set. The earlier null check already returned.
    /* v8 ignore next */
    if (!chosen) break;

    const before = new Date(chosen.at.getTime() - 60_000);
    const after = new Date(chosen.at.getTime() + 60_000);
    changes.push({
      at: chosen.at,
      city: useA ? "a" : "b",
      previousDiffMinutes:
        offsetMinutes(pair.b.timeZone, before) - offsetMinutes(pair.a.timeZone, before),
      nextDiffMinutes:
        offsetMinutes(pair.b.timeZone, after) - offsetMinutes(pair.a.timeZone, after),
      previousOffsetMinutes: chosen.previousOffsetMinutes,
      nextOffsetMinutes: chosen.nextOffsetMinutes,
    });
    cursor = chosen.at;
  }

  return changes;
}

function buildHourTable(pair: CityPair, at: Date): HourRow[] {
  const aDate = formatInTimeZone(at, pair.a.timeZone, "yyyy-MM-dd");
  const rows: HourRow[] = [];

  for (let hour = 0; hour < 24; hour++) {
    const utc = fromZonedTime(
      `${aDate}T${String(hour).padStart(2, "0")}:00:00`,
      pair.a.timeZone,
    );
    const bDate = formatInTimeZone(utc, pair.b.timeZone, "yyyy-MM-dd");
    const bHour = Number(formatInTimeZone(utc, pair.b.timeZone, "H"));
    const bMinute = Number(formatInTimeZone(utc, pair.b.timeZone, "m"));
    const bMinutes = bHour * 60 + bMinute;
    const core = inWindow(hour * 60, 9 * 60, 18 * 60) && inWindow(bMinutes, 9 * 60, 18 * 60);
    const practical =
      inWindow(hour * 60, 7 * 60, 22 * 60) && inWindow(bMinutes, 7 * 60, 22 * 60);
    rows.push({
      aMinutes: hour * 60,
      bMinutes,
      bDayOffset: calendarDayDiff(aDate, bDate),
      core,
      practical,
    });
  }

  return rows;
}

function inWindow(minutes: number, start: number, end: number): boolean {
  return minutes >= start && minutes < end;
}

function calendarDayDiff(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split("-").map(Number);
  const [ty, tm, td] = toYmd.split("-").map(Number);
  // formatInTimeZone always emits yyyy-MM-dd, so every part is present.
  /* v8 ignore next 2 */
  const fromUtc = Date.UTC(fy, (fm ?? 1) - 1, fd ?? 1);
  const toUtc = Date.UTC(ty, (tm ?? 1) - 1, td ?? 1);
  return Math.round((toUtc - fromUtc) / DAY_MS);
}

function groupHours(rows: HourRow[], include: (row: HourRow) => boolean): MeetingRange[] {
  const ranges: MeetingRange[] = [];
  let current: MeetingRange | null = null;

  for (const row of rows) {
    if (!include(row)) {
      current = null;
      continue;
    }
    const contiguous =
      current !== null &&
      row.aMinutes === current.aEndMinutes &&
      row.bDayOffset === current.bDayOffset &&
      row.bMinutes === ((current.bEndMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
    if (!current || !contiguous) {
      current = {
        aStartMinutes: row.aMinutes,
        aEndMinutes: row.aMinutes + 60,
        bStartMinutes: row.bMinutes,
        bEndMinutes: row.bMinutes + 60,
        bDayOffset: row.bDayOffset,
      };
      ranges.push(current);
      continue;
    }
    current.aEndMinutes += 60;
    current.bEndMinutes += 60;
  }

  return ranges;
}

/**
 * Format an absolute hour count, keeping a 30-minute remainder.
 *
 * India Standard Time makes several pairs land on x hours 30 minutes.
 * Callers pass `Math.abs(diffMinutes)`.
 *
 * @param totalMinutes - Non-negative length.
 * @param locale - `ja` uses 時間/分, `en` uses hour/minute words.
 * @returns A short duration phrase.
 * @example
 * ```ts
 * formatDuration(210, "ja"); // "3時間30分"
 * ```
 */
export function formatDuration(totalMinutes: number, locale: "ja" | "en" | "ko"): string {
  const abs = Math.abs(Math.round(totalMinutes));
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  if (locale === "ja") {
    if (hours === 0) return `${minutes}分`;
    if (minutes === 0) return `${hours}時間`;
    return `${hours}時間${minutes}分`;
  }
  if (locale === "ko") {
    if (hours === 0) return `${minutes}분`;
    if (minutes === 0) return `${hours}시간`;
    return `${hours}시간 ${minutes}분`;
  }
  const hourLabel = hours === 1 ? "1 hour" : `${hours} hours`;
  if (hours === 0) return minutes === 1 ? "1 minute" : `${minutes} minutes`;
  if (minutes === 0) return hourLabel;
  const minuteLabel = minutes === 1 ? "1 minute" : `${minutes} minutes`;
  return `${hourLabel} ${minuteLabel}`;
}

/**
 * Format a UTC offset the way a person reads a world clock.
 *
 * @param minutes - East-positive offset minutes.
 * @returns `UTC+9`, `UTC−5`, or `UTC+5:30`. The minus sign is U+2212.
 * @example
 * ```ts
 * formatUtcOffset(330);
 * ```
 */
export function formatUtcOffset(minutes: number): string {
  const sign = minutes < 0 ? "−" : "+";
  const abs = Math.abs(minutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  if (mins === 0) return `UTC${sign}${hours}`;
  return `UTC${sign}${hours}:${String(mins).padStart(2, "0")}`;
}

/**
 * Format minutes-from-midnight as `HH:mm`.
 *
 * Values at or past 24:00 wrap, except an exact end-of-day 1440 which
 * stays `24:00` so a range does not look like it ends at midnight start.
 *
 * @param minutes - Minutes from local midnight. May exceed 1440 for range ends.
 * @returns Zero-padded clock.
 * @example
 * ```ts
 * formatClock(9 * 60);
 * ```
 */
export function formatClock(minutes: number): string {
  if (minutes !== 0 && minutes % (24 * 60) === 0) return "24:00";
  const normalized = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hour = Math.floor(normalized / 60);
  const minute = normalized % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/**
 * Japan-time date already painted in the Linux time-difference screenshots.
 *
 * `2026-11-29T00:00:00.000Z` is 09:00 in Tokyo, so {@link formatJaDate} prints
 * `2026年11月29日`. The visual browser clock stays `2026-11-15` so the English
 * home season does not move. Production never reads this unless
 * `E2E_FREEZE_TIME` is set.
 */
const VISUAL_ARTICLE_ISO = "2026-11-29T00:00:00.000Z";

/**
 * Clock a time-difference article may quote.
 *
 * `/jisa/[slug]` is generated at `next build`, so a bare `new Date()` is
 * written into the HTML and the visual suite fails after midnight.
 * The visual server sets `E2E_FREEZE_TIME=1` for that build only, and this
 * returns {@link VISUAL_ARTICLE_ISO}. Production, `next dev`, and the
 * functional E2E server leave the variable unset and keep `now`.
 *
 * @param now - Instant to keep when the visual flag is off. Tests pass a fixed date.
 * @returns The screenshot instant, or `now`.
 * @example
 * ```ts
 * timeDiffInstant(new Date("2026-12-01T15:00:00.000Z"));
 * ```
 */
export function timeDiffInstant(now = new Date()): Date {
  // Visual builds only. A production build does not set this variable.
  if (process.env.E2E_FREEZE_TIME === "1") return new Date(VISUAL_ARTICLE_ISO);
  return now;
}

/**
 * Local calendar date used in prose, in Japan time so the sentence is stable.
 *
 * @param instant - Fact timestamp.
 * @returns `2026年1月15日` style date.
 * @example
 * ```ts
 * formatJaDate(new Date("2026-01-15T00:00:00Z"));
 * ```
 */
export function formatJaDate(instant: Date): string {
  const label = formatInTimeZone(instant, "Asia/Tokyo", "yyyy-M-d");
  const [year, month, day] = label.split("-");
  return `${year}年${month}月${day}日`;
}

/**
 * English calendar date used in pair-page prose, in Japan time.
 *
 * English `/en/time-difference/[slug]` copy calls this so the sentence
 * matches {@link formatJaDate} without Japanese numerals.
 *
 * @param instant - Fact timestamp.
 * @returns `January 15, 2026` style date.
 * @example
 * ```ts
 * formatEnDate(new Date("2026-01-15T00:00:00Z"));
 * ```
 */
export function formatEnDate(instant: Date): string {
  return formatInTimeZone(instant, "Asia/Tokyo", "MMMM d, yyyy");
}

/**
 * Local wall time in a city, for DST sentences.
 *
 * @param instant - Transition instant.
 * @param timeZone - City zone.
 * @param locale - Japanese or English calendar words.
 * @returns A wall-clock phrase in that city.
 * @example
 * ```ts
 * formatCityWall(new Date("2026-03-08T07:00:00Z"), "America/New_York", "ja");
 * ```
 */
export function formatCityWall(instant: Date, timeZone: string, locale: "ja" | "en" | "ko"): string {
  if (locale === "ja") {
    const label = formatInTimeZone(instant, timeZone, "yyyy-M-d-H-m");
    const [year, month, day, hour, minute] = label.split("-");
    const minuteLabel = minute === "0" ? "" : `${minute}分`;
    return `${year}年${month}月${day}日 ${hour}時${minuteLabel}`;
  }
  if (locale === "ko") {
    const label = formatInTimeZone(instant, timeZone, "yyyy-M-d-H-m");
    const [year, month, day, hour, minute] = label.split("-");
    const minuteLabel = minute === "0" ? "" : ` ${minute}분`;
    return `${year}년 ${month}월 ${day}일 ${hour}시${minuteLabel}`;
  }
  return formatInTimeZone(instant, timeZone, "MMM d, yyyy HH:mm");
}
