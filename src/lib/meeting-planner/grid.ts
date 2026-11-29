import {
  calendarDayDiff,
  clockFromMinutes,
  dstChangeWithinLookahead,
  formatYmd,
  isWorkingMinutes,
  localDayInstants,
  offsetMinutes,
  zonedParts,
  type OffsetChange,
} from "@/lib/meeting-planner/time";

export type CityClock = {
  timeZone: string;
  /** Minutes from that city's local midnight. */
  minutes: number;
  clock: string;
  /** Civil days ahead of the anchor date. Negative means the previous day. */
  dayOffset: number;
  offsetMinutes: number;
  /** True when this city is inside 09:00–18:00. */
  working: boolean;
};

export type GridSlot = {
  instant: Date;
  /** True when every selected city is inside working hours. */
  overlap: boolean;
  cities: CityClock[];
};

export type CitySpan = {
  timeZone: string;
  startClock: string;
  endClock: string;
  startDayOffset: number;
  endDayOffset: number;
};

export type OverlapSpan = {
  /** Real hours in the run. Each column is one hour. */
  hours: number;
  start: Date;
  /** Exclusive end, one hour after the last overlapping column. */
  end: Date;
  cities: CitySpan[];
};

export type MeetingGrid = {
  date: string;
  anchorTimeZone: string;
  timeZones: string[];
  slots: GridSlot[];
  overlaps: OverlapSpan[];
  notices: Array<OffsetChange & { timeZone: string }>;
};

/**
 * Build the aligned 24-hour (or DST-length) grid for one date and 2–5 zones.
 *
 * The meeting planner renders this on the server and again in the browser
 * after the visitor changes the URL state. The anchor zone is the first
 * entry: its civil date supplies the columns.
 *
 * @param input - Chosen date (`YYYY-MM-DD`) and IANA zones, anchor first.
 * @returns Columns, the runs where every city is in 09:00–18:00, and nearby DST notes.
 * @throws When `timeZones` is empty. Callers pass a parsed planner state.
 * @example
 * ```ts
 * buildMeetingGrid({
 *   date: "2026-10-25",
 *   timeZones: ["Europe/London", "America/New_York"],
 * });
 * ```
 */
export function buildMeetingGrid(input: { date: string; timeZones: string[] }): MeetingGrid {
  const anchorTimeZone = input.timeZones[0];
  if (!anchorTimeZone) {
    throw new Error("Meeting grid needs an anchor time zone");
  }
  const slots = localDayInstants(anchorTimeZone, input.date).map((instant) => {
    const cities = input.timeZones.map((timeZone) => clockAt(timeZone, instant, input.date));
    return {
      instant,
      overlap: cities.every((city) => city.working),
      cities,
    };
  });

  return {
    date: input.date,
    anchorTimeZone,
    timeZones: input.timeZones.slice(),
    slots,
    overlaps: groupOverlaps(slots, input.date),
    notices: input.timeZones.flatMap((timeZone) => {
      const change = dstChangeWithinLookahead(timeZone, input.date);
      return change ? [{ timeZone, ...change }] : [];
    }),
  };
}

function clockAt(timeZone: string, instant: Date, anchorDate: string): CityClock {
  const parts = zonedParts(timeZone, instant);
  const minutes = parts.hour * 60 + parts.minute;
  return {
    timeZone,
    minutes,
    clock: clockFromMinutes(minutes),
    dayOffset: calendarDayDiff(anchorDate, formatYmd(parts.year, parts.month, parts.day)),
    offsetMinutes: offsetMinutes(timeZone, instant),
    working: isWorkingMinutes(minutes),
  };
}

function groupOverlaps(slots: GridSlot[], anchorDate: string): OverlapSpan[] {
  const spans: OverlapSpan[] = [];
  let run: GridSlot[] = [];

  const flush = () => {
    if (run.length === 0) return;
    const first = run[0];
    const last = run[run.length - 1];
    // run.length > 0, so both ends exist. The check satisfies the type.
    /* v8 ignore next */
    if (!first || !last) return;
    const end = new Date(last.instant.getTime() + 60 * 60 * 1000);
    spans.push({
      hours: run.length,
      start: first.instant,
      end,
      cities: first.cities.map((city) => {
        const endParts = zonedParts(city.timeZone, end);
        return {
          timeZone: city.timeZone,
          startClock: city.clock,
          endClock: clockFromMinutes(endParts.hour * 60 + endParts.minute),
          startDayOffset: city.dayOffset,
          endDayOffset: calendarDayDiff(
            anchorDate,
            formatYmd(endParts.year, endParts.month, endParts.day),
          ),
        };
      }),
    });
    run = [];
  };

  for (const slot of slots) {
    if (!slot.overlap) {
      flush();
      continue;
    }
    run.push(slot);
  }
  flush();
  return spans;
}
