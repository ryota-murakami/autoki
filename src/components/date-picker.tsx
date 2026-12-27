"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatLocalizedDate } from "@/lib/dates";
import {
  DESKTOP_MIN_WIDTH_PX,
  PANEL_PADDING_PX,
  SHEET_PADDING_X_PX,
  WEEKDAY_LABELS,
  accessibleDayLabel,
  applyRangeTap,
  buildMonthGrid,
  canShowPreviousMonth,
  monthKey,
  monthTitle,
  moveCalendarFocus,
  orderedRange,
  popoverBox,
  shiftMonth,
  weekdayIndex,
  type PopoverBox,
  type RangePick,
} from "@/lib/date-picker";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

const triggerClass =
  "flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 text-left text-base text-slate-900 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 sm:text-sm";

const iconButtonClass =
  "inline-flex size-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30 dark:text-slate-200 dark:hover:bg-slate-800";

type DialogProps = {
  dialogId: string;
  anchor: HTMLElement;
  month: string;
  onMonthChange: (month: string) => void;
  focusIso: string;
  onFocusDay: (iso: string) => void;
  today: string;
  minDate: string;
  hint: string;
  purpose: string;
  highlightStart: string;
  highlightEnd: string;
  previewing: boolean;
  showDone: boolean;
  onSelect: (iso: string) => void;
  onHover: (iso: string | null) => void;
  onClose: () => void;
  onDone?: () => void;
};

/**
 * Month grid in a popover that stays inside the viewport.
 *
 * Phones get a bottom sheet so each day stays at least 44px wide.
 * Wider windows pin the panel to the field that opened it. {@link DateField}
 * and {@link DateRangeField} mount this after the trigger is pressed.
 * The range 決定 button stays outside the scrolling month so a short
 * desktop popover cannot clip it.
 */
function CalendarDialog(props: DialogProps) {
  const { t, locale } = useI18n();
  const uid = useId();
  const titleId = `${uid}-title`;
  const hintId = `${uid}-hint`;
  const [box, setBox] = useState<PopoverBox | null>(null);
  const [bottomInset, setBottomInset] = useState(0);
  const pendingFocus = useRef<string | null>(props.focusIso);

  useEffect(() => {
    const measure = () => {
      const rect = props.anchor.getBoundingClientRect();
      const layoutWidth = document.documentElement.clientWidth;
      // Device mode can leave innerWidth at the monitor size. The media query
      // follows the layout viewport, which is what the visitor actually sees.
      const narrow = window.matchMedia(`(max-width: ${DESKTOP_MIN_WIDTH_PX - 1}px)`).matches;
      // The layout bottom sits under the mobile browser bar. Lift the sheet
      // into the visual viewport so the last week is on screen without scrolling.
      const viewport = window.visualViewport!;
      const visualHeight = viewport.height;
      setBottomInset(Math.max(0, window.innerHeight - viewport.offsetTop - visualHeight));
      setBox(
        popoverBox({
          anchorTop: rect.top,
          anchorBottom: rect.bottom,
          anchorLeft: rect.left,
          viewportWidth: narrow ? Math.min(layoutWidth, DESKTOP_MIN_WIDTH_PX - 1) : layoutWidth,
          viewportHeight: narrow ? visualHeight : window.innerHeight,
          panelHeight: 480,
        }),
      );
    };
    measure();
    const viewport = window.visualViewport!;
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
    };
  }, [props.anchor]);

  useEffect(() => {
    if (box?.placement !== "sheet") return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [box?.placement]);

  useEffect(() => {
    const anchor = props.anchor;
    return () => {
      anchor.focus();
    };
  }, [props.anchor]);

  useEffect(() => {
    if (!box || !pendingFocus.current) return;
    const node = document.getElementById(`${uid}-${pendingFocus.current}`);
    if (!node) return;
    pendingFocus.current = null;
    node.focus();
  }, [box, props.focusIso, props.month, uid]);

  if (typeof document === "undefined" || !box) return null;

  const weeks = buildMonthGrid(props.month, props.today, props.minDate);
  const canPrev = canShowPreviousMonth(props.month, props.minDate);
  const sheet = box.placement === "sheet";
  // Horizontal padding is the same inset {@link dayCellWidth} divides by seven.
  const style: CSSProperties = sheet
    ? {
        paddingTop: 4,
        paddingBottom: "max(12px, env(safe-area-inset-bottom))",
        paddingLeft: SHEET_PADDING_X_PX,
        paddingRight: SHEET_PADDING_X_PX,
        maxHeight: box.maxHeight,
        bottom: bottomInset,
      }
    : {
        left: box.left,
        top: box.top,
        width: box.width,
        maxHeight: box.maxHeight,
        padding: PANEL_PADDING_PX,
      };

  const onGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = moveCalendarFocus(props.focusIso, event.key, props.minDate);
    if (next == null) return;
    event.preventDefault();
    if (next === props.focusIso) return;
    pendingFocus.current = next;
    const nextMonth = monthKey(next);
    if (nextMonth && nextMonth !== props.month) props.onMonthChange(nextMonth);
    props.onFocusDay(next);
  };

  const onDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      props.onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled)")];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        tabIndex={-1}
        aria-label={t.datePicker.close}
        className={cn("absolute inset-0 cursor-default", sheet ? "bg-slate-950/40" : "bg-transparent")}
        onClick={props.onClose}
      />
      <div
        id={props.dialogId}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-purpose ${titleId}`}
        aria-describedby={props.hint ? hintId : undefined}
        onKeyDown={onDialogKeyDown}
        style={style}
        className={cn(
          // Flex + a pinned 決定 row. A short desktop popover used to clip the
          // button because the whole panel scrolled under maxHeight.
          "z-10 flex flex-col overflow-hidden bg-white text-slate-900 shadow-xl ring-1 ring-slate-200 dark:bg-slate-950 dark:text-slate-50 dark:ring-slate-700",
          // Inset ring on the sheet so the 1px outline cannot widen the viewport.
          sheet ? "fixed inset-x-0 bottom-0 w-full min-w-0 max-w-full rounded-t-2xl ring-inset" : "fixed max-w-[calc(100vw-1rem)] rounded-2xl",
        )}
      >
        <p id={`${uid}-purpose`} className="sr-only">
          {props.purpose}
        </p>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem_2.75rem] items-center">
            <button
              type="button"
              className={iconButtonClass}
              aria-label={t.datePicker.prevMonth}
              disabled={!canPrev}
              onClick={() => props.onMonthChange(shiftMonth(props.month, -1))}
            >
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
            <h2 id={titleId} className="truncate text-center text-sm font-semibold">
              {monthTitle(props.month, locale)}
            </h2>
            <button
              type="button"
              className={iconButtonClass}
              aria-label={t.datePicker.nextMonth}
              onClick={() => props.onMonthChange(shiftMonth(props.month, 1))}
            >
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
            <button
              type="button"
              className={cn(iconButtonClass, "text-slate-500 dark:text-slate-400")}
              aria-label={t.datePicker.close}
              onClick={props.onClose}
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          {props.hint ? (
            <p id={hintId} aria-live="polite" className="px-1 pb-1 text-sm leading-5 text-slate-500 dark:text-slate-400">
              {props.hint}
            </p>
          ) : null}
          <div
            role="grid"
            aria-labelledby={titleId}
            className="w-full min-w-0"
            onKeyDown={onGridKeyDown}
            onMouseLeave={() => props.onHover(null)}
          >
            <div role="row" className="grid w-full min-w-0 grid-cols-7">
              {WEEKDAY_LABELS[locale].map((label) => (
                <div
                  key={label}
                  role="columnheader"
                  className="flex h-8 items-center justify-center text-xs font-medium text-slate-500 dark:text-slate-400"
                >
                  {label}
                </div>
              ))}
            </div>
            {weeks.map((week) => (
              <div role="row" key={week[0]?.iso} className="grid w-full min-w-0 grid-cols-7">
                {week.map((cell) => {
                  const inRange =
                    props.highlightStart !== "" &&
                    cell.iso >= props.highlightStart &&
                    cell.iso <= props.highlightEnd;
                  return (
                    <button
                      key={cell.iso}
                      id={`${uid}-${cell.iso}`}
                      type="button"
                      role="gridcell"
                      data-date={cell.iso}
                      data-today={cell.isToday ? "true" : undefined}
                      disabled={cell.disabled}
                      tabIndex={cell.disabled ? undefined : cell.iso === props.focusIso ? 0 : -1}
                      aria-selected={inRange}
                      aria-current={cell.isToday ? "date" : undefined}
                      aria-label={accessibleDayLabel(cell.iso, locale, props.today, t.datePicker.today)}
                      onMouseEnter={() => {
                        if (!cell.disabled) props.onHover(cell.iso);
                      }}
                      onClick={() => props.onSelect(cell.iso)}
                      className={cn(
                        "flex h-11 w-full min-w-0 touch-manipulation items-center justify-center text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500",
                        dayRadius(cell.iso, props.highlightStart, props.highlightEnd),
                        dayTone(cell, props.highlightStart, props.highlightEnd, props.previewing),
                      )}
                    >
                      <span>{Number(cell.iso.slice(8))}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        {props.showDone ? (
          <Button type="button" className="mt-2 w-full shrink-0" onClick={props.onDone ?? props.onClose}>
            {t.datePicker.done}
          </Button>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Fill for one day: solid ends, a softer bar between them, today always ringed.
 *
 * Disabled days before `minDate` stay muted. A disabled day that is still the
 * current value keeps a faint accent so the field and the grid agree.
 */
function dayTone(
  cell: { iso: string; disabled: boolean; isToday: boolean; inMonth: boolean },
  start: string,
  end: string,
  previewing: boolean,
): string {
  const inRange = start !== "" && cell.iso >= start && cell.iso <= end;
  if (cell.disabled) {
    if (inRange) return "cursor-not-allowed bg-emerald-600/40 text-white";
    return "cursor-not-allowed text-slate-300 dark:text-slate-700";
  }
  if (!inRange) {
    if (cell.isToday) {
      return "rounded-full font-semibold text-emerald-700 ring-2 ring-inset ring-emerald-500 dark:text-emerald-300";
    }
    if (!cell.inMonth) {
      return "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900";
    }
    return "text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-900";
  }
  const isEndpoint = start === end || cell.iso === start || cell.iso === end;
  if (isEndpoint) {
    return cn(
      "bg-emerald-600 font-semibold text-white",
      cell.isToday && "rounded-full ring-2 ring-inset ring-white dark:ring-emerald-200",
    );
  }
  return cn(
    previewing
      ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
      : "bg-emerald-100 text-emerald-950 dark:bg-emerald-900/70 dark:text-emerald-50",
    cell.isToday && "rounded-full ring-2 ring-inset ring-emerald-600 dark:ring-emerald-300",
  );
}

/**
 * Round the outer corners of a range so each week reads as one bar.
 *
 * @param iso - Cell day, `yyyy-MM-dd`.
 * @param start - First highlighted day.
 * @param end - Last highlighted day.
 * @returns Tailwind radius classes.
 */
function dayRadius(iso: string, start: string, end: string): string {
  if (!start || !end || iso < start || iso > end || start === end) return "rounded-xl";
  const column = weekdayIndex(iso);
  const roundLeft = iso === start || column === 0;
  const roundRight = iso === end || column === 6;
  if (roundLeft && roundRight) return "rounded-xl";
  if (roundLeft) return "rounded-l-xl";
  if (roundRight) return "rounded-r-xl";
  return "rounded-none";
}

type DateFieldProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Organizer-zone today, `yyyy-MM-dd`. Days before this are disabled. */
  today: string;
  minDate?: string;
  className?: string;
  /** True when submit failed because this day is not a candidate yet. */
  invalid?: boolean;
  /** Id of the error next to the calendar. */
  describedBy?: string;
};

/**
 * Single-day field that opens the month calendar.
 *
 * Replaces `<input type="date">` on the create form, the candidate editor,
 * and the meeting planner. The value stays a `yyyy-MM-dd` string.
 *
 * @param props - Controlled day and the earliest selectable day.
 * @example
 * ```tsx
 * <DateField id="newDate" value={day} today={today} onChange={setDay} />
 * ```
 */
export function DateField({
  id,
  value,
  onChange,
  today,
  minDate,
  className,
  invalid = false,
  describedBy,
}: DateFieldProps) {
  const { t, locale } = useI18n();
  const minimum = minDate ?? today;
  const dialogId = useId();
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [month, setMonth] = useState(() => monthKey(value || today));
  const [focusIso, setFocusIso] = useState(value || today);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const openFrom = () => {
    const preferred = value >= minimum ? value : minimum;
    setFocusIso(preferred);
    setMonth(monthKey(preferred) || monthKey(minimum));
    setAnchor(buttonRef.current);
    setOpen(true);
  };

  return (
    <div className={className}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        className={cn(triggerClass, invalid && "border-red-400 ring-2 ring-red-200")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-describedby={describedBy}
        onClick={openFrom}
      >
        <span className="truncate">
          {value ? formatLocalizedDate(value, locale) : t.datePicker.dialogLabel}
        </span>
        <Calendar className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      </button>
      {open && anchor ? (
        <CalendarDialog
          dialogId={dialogId}
          anchor={anchor}
          month={month}
          onMonthChange={setMonth}
          focusIso={focusIso}
          onFocusDay={setFocusIso}
          today={today}
          minDate={minimum}
          hint=""
          purpose={t.datePicker.dialogLabel}
          highlightStart={value}
          highlightEnd={value}
          previewing={false}
          showDone={false}
          onHover={() => {}}
          onSelect={(iso) => {
            if (iso < minimum) return;
            onChange(iso);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

type DateRangeFieldProps = {
  startId: string;
  endId: string;
  startLabel: string;
  endLabel: string;
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  /** Organizer-zone today, `yyyy-MM-dd`. */
  today: string;
  minDate?: string;
  /** True when submit failed because no day in this range can be saved. */
  invalid?: boolean;
  /** Id of the error next to the calendar. */
  describedBy?: string;
};

/**
 * Start and end fields that share one range calendar.
 *
 * The first tap sets the start and waits. The second tap sets the end and
 * highlights the days between them. Closing before that second tap keeps
 * the range the form already had.
 *
 * @param props - Controlled range and the visible labels for each end.
 * @example
 * ```tsx
 * <DateRangeField
 *   startId="rangeStart"
 *   endId="rangeEnd"
 *   startLabel="Start"
 *   endLabel="End"
 *   start={start}
 *   end={end}
 *   today={today}
 *   onChange={(nextStart, nextEnd) => setRange(nextStart, nextEnd)}
 * />
 * ```
 */
export function DateRangeField({
  startId,
  endId,
  startLabel,
  endLabel,
  start,
  end,
  onChange,
  today,
  minDate,
  invalid = false,
  describedBy,
}: DateRangeFieldProps) {
  const { t, locale } = useI18n();
  const minimum = minDate ?? today;
  const hintId = useId();
  const dialogId = useId();
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [draft, setDraft] = useState<RangePick | null>(null);
  const [hoverIso, setHoverIso] = useState<string | null>(null);
  const [month, setMonth] = useState(() => monthKey(start || today));
  const [focusIso, setFocusIso] = useState(start || today);
  const startRef = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLButtonElement>(null);

  const described = [hintId, describedBy].filter(Boolean).join(" ") || undefined;
  const shown: RangePick = draft ?? { start, end, pending: false };
  const preview =
    shown.pending && hoverIso && hoverIso >= minimum ? orderedRange(shown.start, hoverIso) : null;
  const highlight = preview ?? { start: shown.start, end: shown.end };

  const openFrom = (element: HTMLButtonElement) => {
    const preferred = shown.start >= minimum ? shown.start : minimum;
    setFocusIso(preferred);
    setMonth(monthKey(preferred) || monthKey(minimum));
    setAnchor(element);
    setOpen(true);
  };

  const close = () => {
    // Backdrop and Escape drop an unfinished start tap. The previous range stays.
    setDraft(null);
    setHoverIso(null);
    setOpen(false);
  };

  const finish = () => {
    // Done with only a start tap keeps that day as a one-day range.
    if (draft?.pending) onChange(draft.start, draft.start);
    close();
  };

  const select = (iso: string) => {
    if (iso < minimum) return;
    const next = applyRangeTap(shown, iso);
    // The end field stays on the previous range until the second tap lands.
    if (next.pending) {
      setDraft(next);
      setHoverIso(null);
      setFocusIso(iso);
      return;
    }
    setDraft(null);
    setHoverIso(null);
    onChange(next.start, next.end);
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={startId}>{startLabel}</Label>
          <button
            ref={startRef}
            id={startId}
            type="button"
            className={cn(triggerClass, invalid && "border-red-400 ring-2 ring-red-200")}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={open ? dialogId : undefined}
            aria-describedby={described}
            onClick={() => {
              if (startRef.current) openFrom(startRef.current);
            }}
          >
            <span className="truncate">{formatLocalizedDate(shown.start, locale)}</span>
            <Calendar className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          </button>
        </div>
        <div className="space-y-2">
          <Label htmlFor={endId}>{endLabel}</Label>
          <button
            ref={endRef}
            id={endId}
            type="button"
            className={cn(triggerClass, invalid && "border-red-400 ring-2 ring-red-200")}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={open ? dialogId : undefined}
            aria-describedby={described}
            onClick={() => {
              if (endRef.current) openFrom(endRef.current);
            }}
          >
            <span className={cn("truncate", shown.pending && "text-emerald-700 dark:text-emerald-300")}>
              {shown.pending ? t.datePicker.chooseEnd : formatLocalizedDate(shown.end, locale)}
            </span>
            <Calendar className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          </button>
        </div>
      </div>
      {/* The closed field already shows the selected days. The how-to stays in the open calendar. */}
      <p id={hintId} className="sr-only">
        {t.datePicker.rangeHint}
      </p>
      {open && anchor ? (
        <CalendarDialog
          dialogId={dialogId}
          anchor={anchor}
          month={month}
          onMonthChange={setMonth}
          focusIso={focusIso}
          onFocusDay={(iso) => {
            setFocusIso(iso);
            if (shown.pending) setHoverIso(iso);
          }}
          today={today}
          minDate={minimum}
          hint={shown.pending ? t.datePicker.rangePending : t.datePicker.rangeHint}
          purpose={t.datePicker.rangeDialogLabel}
          highlightStart={highlight.start}
          highlightEnd={highlight.end}
          previewing={preview != null}
          showDone
          onHover={setHoverIso}
          onSelect={select}
          onClose={close}
          onDone={finish}
        />
      ) : null}
    </div>
  );
}
