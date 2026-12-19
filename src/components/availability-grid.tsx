import { HorizontalScroll, horizontalScrollClass } from "@/components/horizontal-scroll";
import { formatLocalizedDate } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/messages";
import type { AnswerState, SlotAnswers } from "@/lib/availability";
import { cycleAnswerState } from "@/lib/availability";
import { buildViewerSlotGrid, formatClockRange, type DisplaySlot } from "@/lib/slots";
import { cn } from "@/lib/utils";

function cellClass(state: AnswerState | undefined): string {
  if (state === "yes") {
    return "border-emerald-600 bg-emerald-600 text-white";
  }
  if (state === "maybe") {
    return "border-amber-400 bg-amber-400 text-amber-950";
  }
  if (state === "no") {
    // Hover must stay dark. `hover:bg-rose-200` alone paints a light pink under rose-50 text.
    return "border-rose-700 bg-rose-100 text-rose-950 hover:bg-rose-200 dark:border-rose-500/70 dark:bg-rose-950/90 dark:text-rose-100 dark:hover:bg-rose-900 dark:hover:text-rose-50";
  }
  // Untouched. Grey, with the dash and clock still dark enough to read.
  return "border-slate-200 bg-slate-100 text-slate-800 hover:border-slate-300 hover:bg-slate-200/70 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700";
}

function stateLabel(
  state: AnswerState | undefined,
  labels: { yes: string; maybe: string; no: string; unanswered: string },
): string {
  if (state === "yes") return labels.yes;
  if (state === "maybe") return labels.maybe;
  if (state === "no") return labels.no;
  return labels.unanswered;
}

/** Glyph on the cell. Unanswered stays a dash. 不可 is × so it is not only a color. */
function stateGlyph(
  state: AnswerState | undefined,
  labels: { yes: string; maybe: string; no: string },
): string {
  if (state === "yes") return labels.yes;
  if (state === "maybe") return labels.maybe;
  if (state === "no") return "×";
  return "—";
}

/**
 * Days × times answer grid in the viewer's timezone.
 *
 * Untapped cells start grey (未回答). A tap cycles yes → maybe → no → yes,
 * or yes → no → yes when {@link AvailabilityGrid} is passed `allowMaybe={false}`.
 * A sticky time column and each day cell stay wide enough for one
 * 14px line (`20:00–21:00`). Extra days scroll; the hint shows only
 * while a column is still off-screen.
 *
 * @param displaySlots - {@link getDisplaySlots} rows.
 * @param answers - Current mark map. A missing key renders as unanswered.
 * @param onChange - Full map after one cell cycles.
 * @param scrollHint - Shown only when the grid overflows.
 */
export function AvailabilityGrid({
  displaySlots,
  answers,
  locale,
  labels,
  scrollHint,
  allowMaybe = true,
  durationMinutes,
  onChange,
}: {
  displaySlots: readonly DisplaySlot[];
  answers: SlotAnswers;
  locale: Locale;
  labels: { yes: string; maybe: string; no: string; unanswered: string };
  scrollHint: string;
  /** Slot length. When set, each cell shows `10:00–12:00` instead of the start. */
  /** False skips たぶん. A leftover maybe is cycled as if it were unanswered. */
  allowMaybe?: boolean;
  durationMinutes?: number;
  onChange: (next: SlotAnswers) => void;
}) {
  const grid = buildViewerSlotGrid(displaySlots);

  const cycle = (slot: DisplaySlot) => {
    const nextState = cycleAnswerState(answers[slot.slotKey], { allowMaybe });
    onChange({ ...answers, [slot.slotKey]: nextState });
  };

  return (
    <HorizontalScroll
      hint={scrollHint}
      className={cn(
        "rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950",
        horizontalScrollClass(),
      )}
    >
      <table className="w-full min-w-max border-collapse text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-20 min-w-[7rem] bg-white px-1 py-2 text-left font-medium text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              {"\u00a0"}
            </th>
            {grid.days.map((day) => (
              <th
                key={day}
                className="min-w-[7rem] whitespace-nowrap px-1 py-2 text-center text-sm font-semibold leading-5 text-slate-800 [overflow-wrap:normal] dark:text-slate-100"
              >
                {formatLocalizedDate(day, locale)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.times.map((time) => (
            <tr key={time}>
              <th className="sticky left-0 z-10 min-w-[7rem] bg-white px-1 py-1 text-left font-semibold text-slate-800 dark:bg-slate-950 dark:text-slate-100">
                <ClockLines start={time} durationMinutes={durationMinutes} />
              </th>
              {grid.days.map((day) => {
                const slot = grid.at(day, time);
                if (!slot) {
                  return (
                    <td key={day} className="px-0.5 py-0.5">
                      <div className="min-h-16 min-w-[7rem] rounded-lg bg-slate-50 dark:bg-slate-900/60" />
                    </td>
                  );
                }

                const state = answers[slot.slotKey];
                const unanswered = state === undefined || state === "unanswered";
                return (
                  <td key={day} className="px-0.5 py-0.5">
                    <button
                      type="button"
                      onClick={() => cycle(slot)}
                      data-answer-state={unanswered ? "unanswered" : state}
                      aria-label={`${slot.viewerLabel}: ${stateLabel(state, labels)}`}
                      className={cn(
                        "flex min-h-16 w-full min-w-[7rem] scroll-mb-40 flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1.5 text-center text-sm transition-colors",
                        cellClass(state),
                      )}
                    >
                      <span className="text-sm font-semibold leading-5">
                        {stateGlyph(state, labels)}
                      </span>
                      <ClockLines
                        start={slot.organizerLabel.split(" ")[1] ?? slot.viewerTime}
                        durationMinutes={durationMinutes}
                      />
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </HorizontalScroll>
  );
}

/**
 * One clock, or `20:00–21:00`, on a single 14px line.
 *
 * The answer cell and the sticky row header both call this. Splitting at
 * the dash, or letting `overflow-wrap: anywhere` break `20:00`, made the
 * time two unreadably small lines.
 *
 * @param start - `HH:mm`, or "" when the slot has no clock.
 * @param durationMinutes - Slot length. Non-positive values show `start` only.
 */
function ClockLines({
  start,
  durationMinutes,
}: {
  start: string;
  durationMinutes?: number;
}) {
  if (!start) return null;
  // A missing length is the start clock. A range stays one string.
  const label =
    !durationMinutes || durationMinutes <= 0 ? start : formatClockRange(start, durationMinutes);
  return (
    <span
      data-answer-clock=""
      className="block whitespace-nowrap text-sm font-semibold leading-5 [overflow-wrap:normal]"
    >
      {label}
    </span>
  );
}
