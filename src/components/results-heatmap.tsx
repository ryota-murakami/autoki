import { formatLocalizedDate } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/messages";
import {
  buildViewerSlotGrid,
  formatScore,
  heatmapClass,
  type DisplaySlot,
  type SlotOverlap,
} from "@/lib/slots";
import { cn } from "@/lib/utils";

/**
 * Days (columns) × times (rows) overlap heatmap in the viewer timezone.
 *
 * Outlined cells are slots where everyone can attend (yes or maybe).
 * Scrolls horizontally at 375px with a sticky time column.
 *
 * @param displaySlots - Viewer-mapped slots.
 * @param overlaps - Weighted scores from {@link computeOverlap}.
 */
export function ResultsHeatmap({
  displaySlots,
  overlaps,
  locale,
  everyoneLabel,
}: {
  displaySlots: DisplaySlot[];
  overlaps: SlotOverlap[];
  locale: Locale;
  everyoneLabel: string;
}) {
  const grid = buildViewerSlotGrid(displaySlots);
  const byKey = new Map(overlaps.map((slot) => [slot.slotKey, slot]));
  const maxScore = Math.max(0, ...overlaps.map((slot) => slot.score));

  return (
    <div className="overflow-x-auto">
      <table className="min-w-max border-collapse text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 z-20 min-w-[3.25rem] bg-white px-1 py-2 text-left font-medium text-slate-500 dark:bg-slate-950">
              {"\u00a0"}
            </th>
            {grid.days.map((day) => (
              <th
                key={day}
                className="min-w-[5.25rem] px-1 py-2 text-center text-[11px] font-semibold leading-tight text-slate-700 sm:min-w-[6.25rem] dark:text-slate-200"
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
                const display = grid.at(day, time);
                if (!display) {
                  return (
                    <td key={day} className="px-0.5 py-0.5">
                      <div className="min-h-14 rounded-lg bg-slate-50 dark:bg-slate-900/60" />
                    </td>
                  );
                }

                const overlap = byKey.get(display.slotKey);
                const score = overlap?.score ?? 0;
                const everyone = overlap?.everyoneCanAttend ?? false;

                return (
                  <td key={day} className="px-0.5 py-0.5">
                    <div
                      title={
                        overlap
                          ? `${overlap.yesNames.join(", ")}${
                              overlap.maybeNames.length
                                ? ` / ${overlap.maybeNames.join(", ")}`
                                : ""
                            }`
                          : undefined
                      }
                      className={cn(
                        "flex min-h-14 min-w-[5rem] flex-col items-center justify-center rounded-lg px-1 py-1 text-center sm:min-w-[6rem]",
                        heatmapClass(score, maxScore),
                        everyone &&
                          "ring-2 ring-amber-400 ring-offset-1 ring-offset-white dark:ring-offset-slate-950",
                      )}
                    >
                      <div className="font-bold">{formatScore(score)}</div>
                      <div className="text-[10px] opacity-80">
                        ○{overlap?.yesCount ?? 0} △{overlap?.maybeCount ?? 0}
                      </div>
                      {everyone ? (
                        <div className="mt-0.5 text-[9px] font-semibold leading-tight">
                          {everyoneLabel}
                        </div>
                      ) : null}
                    </div>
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
