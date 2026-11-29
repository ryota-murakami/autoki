import { formatClockMinutes, parseSlotKey } from "@/lib/slots";

export type CandidatePreviewDay = {
  date: string;
  times: string[];
  /** Times omitted so a long day does not fill the phone screen. */
  hiddenTimes: number;
};

export type CandidatePreview = {
  slotCount: number;
  dayCount: number;
  hiddenDays: number;
  days: CandidatePreviewDay[];
};

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

/** `09:00–11:00` when a duration is known. Start-only keys stay `09:00`. */
function clockRange(start: string, duration: number | undefined): string {
  if (duration == null || !Number.isFinite(duration) || duration <= 0) return start;
  const [hour, minute] = start.split(":").map(Number);
  // Callers pass `HH:mm` built from a finite hour and minute.
  /* v8 ignore next */
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return start;
  return `${start}–${formatClockMinutes(hour * 60 + minute + duration)}`;
}

/**
 * Group slot keys into a short list the create form can show before submit.
 *
 * The form calls this on every change so the organizer sees the grid they
 * are about to share. Days past `maxDays` and clocks past `maxTimes` stay
 * in the counts and drop out of the list.
 *
 * @param slotKeys - Organizer keys from {@link generateSlotKeys}.
 * @param options - Caps, plus a duration when a key is a range start.
 * @returns Counts plus the first days and clocks.
 * @example
 * ```ts
 * buildCandidatePreview(["2026-11-02T09:00", "2026-11-02T09:30"]);
 * ```
 */
export function buildCandidatePreview(
  slotKeys: string[],
  options?: {
    maxDays?: number;
    maxTimes?: number;
    /** Minutes after each start. Attendance blocks pass `durationByKey` instead. */
    durationMinutes?: number;
    /** Per-key length. A fixed block stores only its start in the slot key. */
    durationByKey?: Record<string, number>;
  },
): CandidatePreview {
  const maxDays = options?.maxDays ?? 4;
  const maxTimes = options?.maxTimes ?? 8;
  const byDay = new Map<string, string[]>();

  for (const key of slotKeys) {
    const parsed = parseSlotKey(key);
    // A key the grid cannot place is not a clock to preview.
    if (!parsed.date || Number.isNaN(parsed.hour) || Number.isNaN(parsed.minute)) continue;
    const time = `${pad2(parsed.hour)}:${pad2(parsed.minute)}`;
    const span = options?.durationByKey?.[key] ?? options?.durationMinutes;
    const label = clockRange(time, span);
    const list = byDay.get(parsed.date);
    if (list) {
      list.push(label);
    } else {
      byDay.set(parsed.date, [label]);
    }
  }

  const dates = [...byDay.keys()].sort();
  const shown = dates.slice(0, maxDays);

  return {
    slotCount: slotKeys.length,
    dayCount: dates.length,
    hiddenDays: Math.max(0, dates.length - shown.length),
    days: shown.map((date) => {
      // `shown` is a prefix of keys this function just inserted.
      /* v8 ignore next */
      const times = byDay.get(date) ?? [];
      return {
        date,
        times: times.slice(0, maxTimes),
        hiddenTimes: Math.max(0, times.length - maxTimes),
      };
    }),
  };
}
