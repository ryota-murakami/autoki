import {
  addDays,
  eachDayOfInterval,
  format,
  parseISO,
  startOfDay,
} from "date-fns";
import { toZonedTime, fromZonedTime } from "date-fns-tz";

/** Slot key format: YYYY-MM-DDTHH in organizer timezone. @example buildSlotKey("2026-09-10", 9) */
export function buildSlotKey(date: string, hour: number): string {
  return `${date}T${hour.toString().padStart(2, "0")}`;
}

/** Parse slot key into date and hour parts. @example parseSlotKey("2026-09-10T09") */
export function parseSlotKey(slotKey: string): { date: string; hour: number } {
  const [date, hourPart] = slotKey.split("T");
  return { date, hour: Number(hourPart) };
}

export type EventSlotConfig = {
  organizerTimezone: string;
  dateMode: "range" | "specific";
  rangeStart?: string | null;
  rangeEnd?: string | null;
  specificDays?: string | null;
  timeStart: number;
  timeEnd: number;
};

/** Build ordered slot keys from event config in organizer TZ. @example generateSlotKeys(config) */
export function generateSlotKeys(config: EventSlotConfig): string[] {
  const days = getEventDays(config);
  const slots: string[] = [];

  for (const day of days) {
    const date = format(day, "yyyy-MM-dd");
    // Loop each hour in the configured window
    for (let hour = config.timeStart; hour < config.timeEnd; hour++) {
      slots.push(buildSlotKey(date, hour));
    }
  }

  return slots;
}

/** Resolve calendar days included in the event. @example getEventDays(config) */
export function getEventDays(config: EventSlotConfig): Date[] {
  if (config.dateMode === "specific" && config.specificDays) {
    const parsed = JSON.parse(config.specificDays) as string[];
    return parsed
      .map((d) => startOfDay(parseISO(d)))
      .sort((a, b) => a.getTime() - b.getTime());
  }

  if (config.rangeStart && config.rangeEnd) {
    return eachDayOfInterval({
      start: parseISO(config.rangeStart),
      end: parseISO(config.rangeEnd),
    });
  }

  return [];
}

export type DisplaySlot = {
  slotKey: string;
  organizerLabel: string;
  viewerLabel: string;
  viewerDate: string;
};

/** Map organizer slots to viewer-local labels for the grid UI. @example getDisplaySlots(keys, "Asia/Tokyo", "America/New_York") */
export function getDisplaySlots(
  slotKeys: string[],
  organizerTimezone: string,
  viewerTimezone: string,
): DisplaySlot[] {
  return slotKeys.map((slotKey) => {
    const { date, hour } = parseSlotKey(slotKey);
    const utcDate = fromZonedTime(
      `${date}T${hour.toString().padStart(2, "0")}:00:00`,
      organizerTimezone,
    );
    const viewerDate = toZonedTime(utcDate, viewerTimezone);

    return {
      slotKey,
      organizerLabel: `${date} ${hour.toString().padStart(2, "0")}:00`,
      viewerLabel: format(viewerDate, "M/d HH:mm"),
      viewerDate: format(viewerDate, "yyyy-MM-dd"),
    };
  });
}

/** Group display slots by viewer-local date for grid rows. @example groupSlotsByViewerDate(slots) */
export function groupSlotsByViewerDate(
  slots: DisplaySlot[],
): Map<string, DisplaySlot[]> {
  const groups = new Map<string, DisplaySlot[]>();
  for (const slot of slots) {
    const existing = groups.get(slot.viewerDate) ?? [];
    existing.push(slot);
    groups.set(slot.viewerDate, existing);
  }
  return groups;
}

/** Default candidate range: today through 6 days ahead in organizer TZ. @example getDefaultDateRange("Asia/Tokyo") */
export function getDefaultDateRange(timezone: string): {
  start: string;
  end: string;
} {
  const now = toZonedTime(new Date(), timezone);
  const start = format(now, "yyyy-MM-dd");
  const end = format(addDays(now, 6), "yyyy-MM-dd");
  return { start, end };
}

/** Common timezone options for selectors. @example TIMEZONE_OPTIONS */
export const TIMEZONE_OPTIONS = [
  { value: "Asia/Tokyo", label: "Asia/Tokyo (JST)" },
  { value: "Asia/Seoul", label: "Asia/Seoul (KST)" },
  { value: "Asia/Shanghai", label: "Asia/Shanghai (CST)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (SGT)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "Europe/Paris", label: "Europe/Paris (CET)" },
  { value: "Europe/Berlin", label: "Europe/Berlin (CET)" },
  { value: "America/New_York", label: "America/New_York (ET)" },
  { value: "America/Chicago", label: "America/Chicago (CT)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PT)" },
  { value: "America/Sao_Paulo", label: "America/Sao_Paulo (BRT)" },
  { value: "Australia/Sydney", label: "Australia/Sydney (AEST)" },
  { value: "Pacific/Auckland", label: "Pacific/Auckland (NZST)" },
  { value: "UTC", label: "UTC" },
];

/** Detect browser timezone with Asia/Tokyo fallback. @example detectTimezone() */
export function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Tokyo";
  } catch {
    return "Asia/Tokyo";
  }
}

export type SlotOverlap = {
  slotKey: string;
  count: number;
  names: string[];
  organizerLabel: string;
};

/** Aggregate availability counts per slot for heatmap. @example computeOverlap(keys, responses, tz) */
export function computeOverlap(
  slotKeys: string[],
  responses: Array<{ displayName: string; slots: string[] }>,
  organizerTimezone: string,
): SlotOverlap[] {
  return slotKeys.map((slotKey) => {
    const names = responses
      .filter((r) => r.slots.includes(slotKey))
      .map((r) => r.displayName);
    const { date, hour } = parseSlotKey(slotKey);

    return {
      slotKey,
      count: names.length,
      names,
      organizerLabel: `${date} ${hour.toString().padStart(2, "0")}:00 (${organizerTimezone})`,
    };
  });
}

/** Return top slots by attendance count. @example getBestSlots(overlaps, 5) */
export function getBestSlots(
  overlaps: SlotOverlap[],
  limit = 5,
): SlotOverlap[] {
  return [...overlaps]
    .filter((slot) => slot.count > 0)
    .sort((a, b) => b.count - a.count || a.slotKey.localeCompare(b.slotKey))
    .slice(0, limit);
}

/** Heatmap color intensity from 0–1 ratio. @example heatmapClass(3, 5) */
export function heatmapClass(count: number, maxCount: number): string {
  if (count <= 0 || maxCount <= 0) {
    return "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400";
  }

  const ratio = count / maxCount;
  if (ratio >= 0.8) return "bg-emerald-600 text-white";
  if (ratio >= 0.6) return "bg-emerald-500 text-white";
  if (ratio >= 0.4) return "bg-emerald-400 text-emerald-950";
  if (ratio >= 0.2) return "bg-emerald-200 text-emerald-900";
  return "bg-emerald-100 text-emerald-800";
}
