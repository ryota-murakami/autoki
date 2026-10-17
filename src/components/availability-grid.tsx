import { formatLocalizedDate } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/messages";
import type { AnswerState, SlotAnswers } from "@/lib/availability";
import { cycleAnswerState } from "@/lib/availability";
import { buildViewerSlotGrid, type DisplaySlot } from "@/lib/slots";
import { cn } from "@/lib/utils";

function cellClass(state: AnswerState | undefined): string {
  if (state === "yes") {
    return "border-emerald-600 bg-emerald-600 text-white";
  }
  if (state === "maybe") {
    return "border-amber-400 bg-amber-400 text-amber-950";
  }
  return "border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-emerald-950/30";
}

function stateLabel(
  state: AnswerState | undefined,
  labels: { yes: string; maybe: string; no: string },
): string {
  if (state === "yes") return labels.yes;
  if (state === "maybe") return labels.maybe;
  return labels.no;
}

/**
 * Days × times answer grid in the viewer's timezone.
 *
 * Click cycles empty → yes → maybe → empty. Horizontal scroll at 375px
 * with a sticky time column.
 *
 * @param displaySlots - {@link getDisplaySlots} rows.
 * @param answers - Current yes/maybe map.
 * @param onChange - Full map after one cell cycles.
 */
export function AvailabilityGrid({
  displaySlots,
  answers,
  locale,
  labels,
  onChange,
}: {
  displaySlots: DisplaySlot[];
  answers: SlotAnswers;
  locale: Locale;
  labels: { yes: string; maybe: string; no: string };
  onChange: (next: SlotAnswers) => void;
}) {
  const grid = buildViewerSlotGrid(displaySlots);

  const cycle = (slot: DisplaySlot) => {
    const nextState = cycleAnswerState(answers[slot.slotKey]);
    const next = { ...answers };
    if (nextState) {
      next[slot.slotKey] = nextState;
    } else {
      delete next[slot.slotKey];
    }
    onChange(next);
  };

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <table className="min-w-max border-collapse text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 z-20 min-w-[3.25rem] bg-white px-1 py-2 text-left font-medium text-slate-500 dark:bg-slate-950">
              {"\u00a0"}
            </th>
            {grid.days.map((day) => (
              <th
                key={day}
                className="min-w-[5.5rem] px-1 py-2 text-center text-[11px] font-semibold leading-tight text-slate-700 sm:min-w-[6.5rem] dark:text-slate-200"
              >
                {formatLocalizedDate(day, locale)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.times.map((time) => (
            <tr key={time}>
              <th className="sticky left-0 z-10 bg-white px-1 py-1 text-left font-semibold text-slate-600 dark:bg-slate-950 dark:text-slate-300">
                {time}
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
                return (
                  <td key={day} className="px-0.5 py-0.5">
                    <button
                      type="button"
                      onClick={() => cycle(slot)}
                      aria-label={`${slot.viewerLabel}: ${stateLabel(state, labels)}`}
                      className={cn(
                        "flex min-h-11 w-full min-w-[5.25rem] scroll-mb-32 flex-col items-center justify-center rounded-lg border px-1 py-1 text-center transition-colors sm:min-w-[6.25rem]",
                        cellClass(state),
                      )}
                    >
                      <span className="font-semibold">
                        {stateLabel(state, labels)}
                      </span>
                      <span
                        className={cn(
                          "text-[10px] opacity-80",
                          state === "yes" && "text-emerald-100",
                          state === undefined && "text-slate-500",
                        )}
                      >
                        {slot.organizerLabel.split(" ")[1]}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
