import { parseSlotKey } from "@/lib/slots";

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

/**
 * Group slot keys into a short list the create form can show before submit.
 *
 * The form calls this on every change so the organizer sees the grid they
 * are about to share. Days past `maxDays` and clocks past `maxTimes` stay
 * in the counts and drop out of the list.
 *
 * @param slotKeys - Organizer keys from {@link generateSlotKeys}.
 * @param options - Caps. Defaults keep a phone-width preview readable.
 * @returns Counts plus the first days and clocks.
 * @example
 * ```ts
 * buildCandidatePreview(["2026-11-02T09:00", "2026-11-02T09:30"]);
 * ```
 */
export function buildCandidatePreview(
  slotKeys: string[],
  options?: { maxDays?: number; maxTimes?: number },
): CandidatePreview {
  const maxDays = options?.maxDays ?? 4;
  const maxTimes = options?.maxTimes ?? 8;
  const byDay = new Map<string, string[]>();

  for (const key of slotKeys) {
    const parsed = parseSlotKey(key);
    // A key the grid cannot place is not a clock to preview.
    if (!parsed.date || Number.isNaN(parsed.hour) || Number.isNaN(parsed.minute)) continue;
    const time = `${pad2(parsed.hour)}:${pad2(parsed.minute)}`;
    const list = byDay.get(parsed.date);
    if (list) {
      list.push(time);
    } else {
      byDay.set(parsed.date, [time]);
    }
  }

  const dates = [...byDay.keys()].sort();
  const shown = dates.slice(0, maxDays);

  return {
    slotCount: slotKeys.length,
    dayCount: dates.length,
    hiddenDays: Math.max(0, dates.length - shown.length),
    days: shown.map((date) => {
      const times = byDay.get(date) ?? [];
      return {
        date,
        times: times.slice(0, maxTimes),
        hiddenTimes: Math.max(0, times.length - maxTimes),
      };
    }),
  };
}
