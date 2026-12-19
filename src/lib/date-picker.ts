import type { Locale } from "@/lib/i18n/messages";
import { addCalendarDays } from "@/lib/slots";

/**
 * Sunday-first weekday headings for the date picker.
 *
 * Japanese is `日` through `土`. English is `Sun` through `Sat`.
 * {@link MonthCalendar} renders these in order, and the grid's first column
 * is always the Sunday returned by {@link weekdayIndex}.
 */
export const WEEKDAY_LABELS: Record<Locale, readonly string[]> = {
  ja: ["日", "月", "火", "水", "木", "金", "土"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  ko: ["일", "월", "화", "수", "목", "금", "토"],
};

const WEEKDAY_LONG: Record<Locale, readonly string[]> = {
  ja: ["日曜日", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  ko: ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"],
};

const MONTH_LONG_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Viewports below this use the bottom sheet so seven days still fit. */
export const DESKTOP_MIN_WIDTH_PX = 640;

/** Desktop popover width. Wide enough for 44px days plus padding. */
export const PANEL_WIDTH_PX = 352;

/** Gap between the popover and the viewport edge. */
export const VIEWPORT_MARGIN_PX = 8;

/** Sheet padding on each side. {@link dayCellWidth} counts both sides. */
export const SHEET_PADDING_X_PX = 4;

/** Desktop panel padding on each side. */
export const PANEL_PADDING_PX = 8;

/** Minimum width and height of a day button. */
export const MIN_DAY_TARGET_PX = 44;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_MONTH = /^(\d{4})-(\d{2})$/;

export type CalendarCell = {
  iso: string;
  inMonth: boolean;
  disabled: boolean;
  isToday: boolean;
};

export type RangePick = {
  start: string;
  end: string;
  /** True after the start tap, until the end tap commits the range. */
  pending: boolean;
};

export type PopoverBox = {
  placement: "sheet" | "bottom" | "top";
  left: number;
  top: number;
  width: number;
  maxHeight: number;
};

/**
 * Weekday index for a calendar day, Sunday = 0.
 *
 * The picker paints columns from this index. UTC parts keep the weekday
 * stable when the runtime zone is west of Greenwich.
 *
 * @param iso - `yyyy-MM-dd`.
 * @returns `0`–`6`, or `-1` when `iso` is not a date.
 */
export function weekdayIndex(iso: string): number {
  const match = ISO_DATE.exec(iso);
  if (!match) return -1;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCDay();
}

/**
 * `yyyy-MM` containing a calendar day.
 *
 * {@link MonthCalendar} uses this to decide which month is on screen.
 *
 * @param iso - `yyyy-MM-dd`.
 * @returns The month key, or `""` when `iso` is not a date.
 */
export function monthKey(iso: string): string {
  const match = ISO_DATE.exec(iso);
  if (!match) return "";
  return `${match[1]}-${match[2]}`;
}

/**
 * Move a `yyyy-MM` by whole months.
 *
 * Next / previous month buttons call this. December rolls into the next year.
 *
 * @param month - `yyyy-MM`.
 * @param delta - Months to add. Negative moves backward.
 * @returns The shifted month, or `month` when it is not a month key.
 */
export function shiftMonth(month: string, delta: number): string {
  const match = ISO_MONTH.exec(month);
  if (!match) return month;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1 + delta, 1));
  const year = date.getUTCFullYear();
  const next = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${next}`;
}

/**
 * How many days the month contains.
 *
 * The grid uses this so February and 31-day months both end on the right cell.
 *
 * @param month - `yyyy-MM`.
 * @returns The day count, or `0` when `month` is not a month key.
 */
export function daysInMonth(month: string): number {
  const match = ISO_MONTH.exec(month);
  if (!match) return 0;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]), 0)).getUTCDate();
}

/**
 * Heading above the day grid.
 *
 * @param month - `yyyy-MM`.
 * @param locale - Autoki UI locale.
 * @returns `2026年10月` or `October 2026`.
 */
export function monthTitle(month: string, locale: Locale): string {
  const match = ISO_MONTH.exec(month);
  if (!match) return month;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (locale === "ja") return `${year}年${monthIndex + 1}月`;
  if (locale === "ko") return `${year}년 ${monthIndex + 1}월`;
  return `${MONTH_LONG_EN[monthIndex] ?? match[2]} ${year}`;
}

/**
 * Spoken name of one day, including the weekday.
 *
 * Day buttons use this as their accessible name so the grid is not just "28".
 *
 * @param iso - `yyyy-MM-dd`.
 * @param locale - Autoki UI locale.
 * @param today - `yyyy-MM-dd` to mark, usually the organizer's today.
 * @param todayWord - Localized word for today, appended when `iso` is that day.
 * @returns A full date name, with the today word when it matches.
 */
export function accessibleDayLabel(
  iso: string,
  locale: Locale,
  today: string,
  todayWord: string,
): string {
  const match = ISO_DATE.exec(iso);
  if (!match) return iso;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const weekday = weekdayIndex(iso);
  // weekdayIndex returns 0–6 for a date that matched ISO_DATE.
  /* v8 ignore next */
  const longName = WEEKDAY_LONG[locale][weekday] ?? "";
  const base =
    locale === "ja"
      ? `${year}年${month}月${day}日 ${longName}`
      : locale === "ko"
        ? `${year}년 ${month}월 ${day}일 ${longName}`
        : `${longName}, ${MONTH_LONG_EN[month - 1] ?? month} ${day}, ${year}`;
  if (iso === today) return `${base}, ${todayWord}`;
  return base;
}

/**
 * Sunday that starts the week containing `iso`.
 *
 * Home moves focus here. The grid's leading cells use the same Sunday.
 *
 * @param iso - Any day in the week.
 * @returns That week's Sunday, `yyyy-MM-dd`.
 */
export function weekStartSunday(iso: string): string {
  const index = weekdayIndex(iso);
  if (index < 0) return iso;
  return addCalendarDays(iso, -index);
}

/**
 * True when the previous month still has a day on or after `minDate`.
 *
 * The previous-month button disables itself when every earlier day is past.
 *
 * @param month - Month currently shown, `yyyy-MM`.
 * @param minDate - Earliest selectable day, `yyyy-MM-dd`.
 * @returns Whether the previous month can be opened.
 */
export function canShowPreviousMonth(month: string, minDate: string): boolean {
  const previous = shiftMonth(month, -1);
  const lastDay = daysInMonth(previous);
  if (lastDay <= 0) return false;
  const last = `${previous}-${String(lastDay).padStart(2, "0")}`;
  return last >= minDate;
}

/**
 * Weeks for one month, Sunday through Saturday, with leading and trailing days.
 *
 * Past days (`iso < minDate`) are disabled. `today` is flagged even when it
 * sits in the leading or trailing week of a neighboring month.
 *
 * @param month - `yyyy-MM` to center the grid on.
 * @param today - `yyyy-MM-dd` highlighted as today.
 * @param minDate - Earliest selectable day. Earlier cells are disabled.
 * @returns Rows of seven cells. Empty when `month` is not a month key.
 */
export function buildMonthGrid(month: string, today: string, minDate: string): CalendarCell[][] {
  if (!ISO_MONTH.test(month)) return [];
  const first = `${month}-01`;
  const lead = weekdayIndex(first);
  const total = lead + daysInMonth(month);
  const weeks = Math.ceil(total / 7);
  const start = addCalendarDays(first, -lead);
  const rows: CalendarCell[][] = [];
  for (let week = 0; week < weeks; week += 1) {
    const row: CalendarCell[] = [];
    for (let column = 0; column < 7; column += 1) {
      const iso = addCalendarDays(start, week * 7 + column);
      row.push({
        iso,
        inMonth: monthKey(iso) === month,
        disabled: iso < minDate,
        isToday: iso === today,
      });
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Apply one tap to a date range.
 *
 * The first tap sets the start and waits. The second tap sets the end.
 * A second tap earlier than the start swaps the two days so the range stays
 * in order. A later tap after a finished range starts over.
 *
 * @param current - Range on screen, including whether an end tap is still needed.
 * @param iso - Day the visitor tapped.
 * @returns The next range. `pending` is true until the end day is chosen.
 */
export function applyRangeTap(current: RangePick, iso: string): RangePick {
  if (!current.pending) {
    return { start: iso, end: iso, pending: true };
  }
  if (iso < current.start) {
    return { start: iso, end: current.start, pending: false };
  }
  return { start: current.start, end: iso, pending: false };
}

/**
 * Order two days so `start <= end`.
 *
 * Hover preview uses this while the pointer is on either side of the start.
 *
 * @param a - First day, `yyyy-MM-dd`.
 * @param b - Second day, `yyyy-MM-dd`.
 * @returns Both days, earlier one first.
 */
export function orderedRange(a: string, b: string): { start: string; end: string } {
  return a <= b ? { start: a, end: b } : { start: b, end: a };
}

/**
 * Same calendar day in another month, clamped to that month's length.
 *
 * PageUp / PageDown use this so January 31 moves to the last day of February
 * instead of spilling into March.
 *
 * @param iso - Current day.
 * @param delta - Months to add. Negative moves backward.
 * @returns The shifted day.
 */
export function shiftMonthClamped(iso: string, delta: number): string {
  const match = ISO_DATE.exec(iso);
  if (!match) return iso;
  const target = shiftMonth(`${match[1]}-${match[2]}`, delta);
  const last = daysInMonth(target);
  const day = Math.min(Number(match[3]), last);
  return `${target}-${String(day).padStart(2, "0")}`;
}

/**
 * Move the roving day focus for an arrow, Home, End, PageUp, or PageDown.
 *
 * A move that would land before `minDate` stops on `minDate`, so past days
 * never take focus. Unhandled keys return null and the grid lets them through.
 *
 * @param iso - Day that currently has focus.
 * @param key - `KeyboardEvent.key`.
 * @param minDate - Earliest day that may be focused.
 * @returns The next day, the same day when the move is blocked, or null.
 */
export function moveCalendarFocus(iso: string, key: string, minDate: string): string | null {
  let next: string | null = null;
  if (key === "ArrowLeft") next = addCalendarDays(iso, -1);
  else if (key === "ArrowRight") next = addCalendarDays(iso, 1);
  else if (key === "ArrowUp") next = addCalendarDays(iso, -7);
  else if (key === "ArrowDown") next = addCalendarDays(iso, 7);
  else if (key === "Home") next = weekStartSunday(iso);
  else if (key === "End") next = addCalendarDays(weekStartSunday(iso), 6);
  else if (key === "PageUp") next = shiftMonthClamped(iso, -1);
  else if (key === "PageDown") next = shiftMonthClamped(iso, 1);
  else return null;
  if (next < minDate) return minDate;
  return next;
}

/**
 * Width of one day column for a viewport.
 *
 * The sheet and the desktop panel use the padding constants from this module,
 * with no gap and no horizontal border, so the column width is the tap width.
 * Callers keep day buttons at least {@link MIN_DAY_TARGET_PX} on a 320px phone.
 *
 * @param viewportWidth - `window.innerWidth` in CSS pixels.
 * @returns The column width in CSS pixels.
 */
export function dayCellWidth(viewportWidth: number): number {
  if (viewportWidth < DESKTOP_MIN_WIDTH_PX) {
    return (viewportWidth - SHEET_PADDING_X_PX * 2) / 7;
  }
  const panel = Math.min(PANEL_WIDTH_PX, viewportWidth - VIEWPORT_MARGIN_PX * 2);
  return (panel - PANEL_PADDING_PX * 2) / 7;
}

/**
 * Place the calendar so it stays inside the viewport.
 *
 * Narrow viewports get a full-width bottom sheet. Wider viewports get a
 * popover under the field, flipped above when the field is near the bottom,
 * and shifted left when the field is near the right edge. Height is the
 * viewport, not only the gap beside the field, so a 800px window can show
 * the month and 決定 together.
 *
 * @param input - Anchor rectangle and viewport size.
 * @returns A box whose horizontal span is inside the viewport.
 */
export function popoverBox(input: {
  anchorTop: number;
  anchorBottom: number;
  anchorLeft: number;
  viewportWidth: number;
  viewportHeight: number;
  panelHeight: number;
}): PopoverBox {
  const { anchorTop, anchorBottom, anchorLeft, viewportWidth, viewportHeight, panelHeight } = input;
  if (viewportWidth < DESKTOP_MIN_WIDTH_PX) {
    return {
      placement: "sheet",
      left: 0,
      top: 0,
      width: viewportWidth,
      maxHeight: Math.max(0, viewportHeight - VIEWPORT_MARGIN_PX),
    };
  }
  const width = Math.min(PANEL_WIDTH_PX, viewportWidth - VIEWPORT_MARGIN_PX * 2);
  let left = anchorLeft;
  if (left + width > viewportWidth - VIEWPORT_MARGIN_PX) {
    left = viewportWidth - VIEWPORT_MARGIN_PX - width;
  }
  if (left < VIEWPORT_MARGIN_PX) left = VIEWPORT_MARGIN_PX;
  const spaceBelow = viewportHeight - anchorBottom - VIEWPORT_MARGIN_PX;
  const spaceAbove = anchorTop - VIEWPORT_MARGIN_PX;
  // A full month is about 460px. Prefer the side that can show it without clipping.
  const needed = Math.min(Math.max(panelHeight, 320), 480);
  const placement =
    spaceBelow >= needed ? "bottom" : spaceAbove > spaceBelow ? "top" : "bottom";
  // The gap beside the field can be shorter than the month. The viewport is the cap.
  const maxHeight = Math.max(160, viewportHeight - VIEWPORT_MARGIN_PX * 2);
  const height = Math.min(panelHeight, maxHeight);
  const preferredTop =
    placement === "bottom"
      ? anchorBottom + VIEWPORT_MARGIN_PX
      : anchorTop - VIEWPORT_MARGIN_PX - height;
  const top = Math.min(
    Math.max(VIEWPORT_MARGIN_PX, preferredTop),
    Math.max(VIEWPORT_MARGIN_PX, viewportHeight - VIEWPORT_MARGIN_PX - height),
  );
  return { placement, left, top, width, maxHeight };
}
