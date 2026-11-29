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
    return "border-slate-300 bg-white text-slate-800 hover:border-slate-400 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100";
  }
  // Untouched. Grey, and not the same white cell as an explicit 不可.
  return "border-slate-200 bg-slate-100 text-slate-400 hover:border-slate-300 hover:bg-slate-200/70 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-500 dark:hover:bg-slate-800";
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

/** Glyph on the cell. Unanswered stays a dash so it has no yes/maybe/no icon. */
function stateGlyph(
  state: AnswerState | undefined,
  labels: { yes: string; maybe: string; no: string },
): string {
  if (state === "yes" || state === "maybe" || state === "no") {
    return stateLabel(state, { ...labels, unanswered: "—" });
  }
  return "—";
}

/**
 * Days × times answer grid in the viewer's timezone.
 *
 * Untapped cells start grey (未回答). A tap cycles yes → maybe → no → yes,
 * or yes → no → yes when {@link AvailabilityGrid} is passed `allowMaybe={false}`.
 * Horizontal scroll at 375px with a sticky time column. Five or more
 * dates overflow a phone, so an edge fade and {@link HorizontalScroll}'s
 * hint appear only while a column is still off-screen.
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
  displaySlots: DisplaySlot[];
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
  // Four days fit a phone and should fill a wide card. More days scroll.
  const fitColumns = grid.days.length > 0 && grid.days.length <= 4;

  const cycle = (slot: DisplaySlot) => {
    const nextState = cycleAnswerState(answers[slot.slotKey], { allowMaybe });
    onChange({ ...answers, [slot.slotKey]: nextState });
  };

  return (
    <HorizontalScroll
      hint={scrollHint}
      className={cn(
        "rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950",
        fitColumns ? "overflow-x-hidden overflow-y-hidden" : horizontalScrollClass(),
      )}
    >
      <table
        className={cn(
          "border-collapse text-xs",
          fitColumns ? "w-full table-fixed" : "min-w-max",
        )}
      >
        <thead>
          <tr>
            <th
              className={cn(
                "sticky left-0 z-20 bg-white px-1 py-2 text-left font-medium text-slate-500 dark:bg-slate-950",
                fitColumns ? "w-12" : "min-w-[3.25rem]",
              )}
            >
              {"\u00a0"}
            </th>
            {grid.days.map((day) => (
              <th
                key={day}
                className={cn(
                  "px-0.5 py-2 text-center text-[10px] font-semibold leading-tight break-words text-slate-700 sm:px-1 sm:text-[11px] dark:text-slate-200",
                  fitColumns ? "w-auto" : "min-w-[5.5rem] sm:min-w-[6.5rem]",
                )}
              >
                {formatLocalizedDate(day, locale)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.times.map((time) => (
            <tr key={time}>
              <th className="sticky left-0 z-10 bg-white px-1 py-1 text-left text-[10px] font-semibold leading-tight text-slate-600 dark:bg-slate-950 dark:text-slate-300">
                <ClockLines start={time} durationMinutes={durationMinutes} />
              </th>
              {grid.days.map((day) => {
                const slot = grid.at(day, time);
                if (!slot) {
                  return (
                    <td key={day} className="px-0.5 py-0.5">
                      <div className="min-h-11 rounded-lg bg-slate-50 dark:bg-slate-900/60" />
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
                        "flex min-h-11 w-full scroll-mb-40 flex-col items-center justify-center rounded-lg border px-1 py-1 text-center transition-colors",
                        !fitColumns && "min-w-[5.25rem] sm:min-w-[6.25rem]",
                        cellClass(state),
                      )}
                    >
                      <span className="font-semibold">
                        {stateGlyph(state, labels)}
                      </span>
                      <span
                        className={cn(
                          "text-[10px] opacity-80",
                          state === "yes" && "text-emerald-100",
                          unanswered && "text-slate-500",
                        )}
                      >
                        <ClockLines
                          start={slot.organizerLabel.split(" ")[1] ?? slot.viewerTime}
                          durationMinutes={durationMinutes}
                        />
                      </span>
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

function ClockLines({
  start,
  durationMinutes,
}: {
  start: string;
  durationMinutes?: number;
}) {
  if (!start) return null;
  if (!durationMinutes || durationMinutes <= 0) return start;
  const range = formatClockRange(start, durationMinutes);
  const dash = range.indexOf("–");
  if (dash < 0) return range;
  return (
    <span className="block leading-tight">
      <span className="block">{range.slice(0, dash)}</span>
      <span className="block">{range.slice(dash)}</span>
    </span>
  );
}
