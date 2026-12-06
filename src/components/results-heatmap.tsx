import { HorizontalScroll, horizontalScrollClass } from "@/components/horizontal-scroll";
import { formatLocalizedDateShort } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/messages";
import {
  buildViewerSlotGrid,
  formatClockRange,
  formatScore,
  heatmapFillClass,
  heatmapOutline,
  overlapAttendanceLabel,
  type DisplaySlot,
  type SlotOverlap,
} from "@/lib/slots";
import { cn } from "@/lib/utils";

/**
 * Days (columns) × times (rows) overlap heatmap in the viewer timezone.
 *
 * The border is only on cells where every answer is ○. A full cell that
 * includes たぶん is amber and has no border. Four day columns fit inside
 * a 390px viewport. Wider grids scroll, with a sticky time column and a
 * hint when the last day would otherwise sit past the edge.
 *
 * @param displaySlots - Viewer-mapped slots.
 * @param overlaps - Weighted scores from {@link computeOverlap}.
 * @param scrollHint - Shown only when the grid overflows.
 */
export function ResultsHeatmap({
  displaySlots,
  overlaps,
  locale,
  durationMinutes,
  everyoneYesLabel,
  everyoneMaybeLabel,
  scrollHint,
}: {
  displaySlots: DisplaySlot[];
  overlaps: SlotOverlap[];
  locale: Locale;
  durationMinutes?: number;
  everyoneYesLabel: string;
  everyoneMaybeLabel: string;
  scrollHint: string;
}) {
  const grid = buildViewerSlotGrid(displaySlots);
  const byKey = new Map(overlaps.map((slot) => [slot.slotKey, slot]));
  const maxScore = Math.max(0, ...overlaps.map((slot) => slot.score));
  // Four days share the card width at 390px. More days keep a readable
  // column and scroll instead of shrinking the score into the gutter.
  const fitColumns = grid.days.length <= 4;
  // 5rem fits `23:30–24:00` at 10px. The old 3rem column split the range.

  return (
    <HorizontalScroll
      hint={scrollHint}
      className={cn(
        "w-full min-w-0 max-w-full py-1",
        // overflow-y must be hidden. `overflow-x: auto` alone computes
        // overflow-y to auto, and a 1px ring used to open a scrollbar that
        // clipped the last day column at 390px.
        fitColumns ? "overflow-x-hidden overflow-y-hidden" : horizontalScrollClass(),
      )}
    >
      <table
        className={cn(
          "border-collapse text-xs",
          fitColumns ? "w-full table-fixed" : "w-max min-w-full",
        )}
      >
        <thead>
          <tr>
            <th className="sticky left-0 z-20 w-20 min-w-20 bg-white px-0.5 py-2 text-left font-medium text-slate-500 dark:bg-slate-950">
              {"\u00a0"}
            </th>
              {grid.days.map((day) => (
                <th
                  key={day}
                  className={cn(
                    "px-0.5 py-2 text-center text-[10px] font-semibold leading-tight break-words text-slate-700 sm:px-1 sm:text-[11px] dark:text-slate-200",
                    fitColumns ? "w-auto" : "min-w-[4.75rem] sm:min-w-[6.25rem]",
                  )}
                >
                  {formatLocalizedDateShort(day, locale)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.times.map((time) => (
              <tr key={time}>
                <th
                  data-heatmap-time=""
                  className="sticky left-0 z-10 w-20 min-w-20 whitespace-nowrap bg-white px-0.5 py-1 text-left font-semibold text-slate-600 dark:bg-slate-950 dark:text-slate-300"
                >
                  <ClockLines start={time} durationMinutes={durationMinutes} />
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
                  // A cell nobody marked stays a dash. Counts are for real answers.
                  const answered =
                    (overlap?.yesCount ?? 0) +
                      (overlap?.maybeCount ?? 0) +
                      (overlap?.noCount ?? 0) >
                    0;
                  // Outline only when every respondent said ○.
                  const outlined = heatmapOutline(overlap ?? null);
                  const attendance = overlap
                    ? overlapAttendanceLabel(overlap, {
                        allYes: everyoneYesLabel,
                        includingMaybe: everyoneMaybeLabel,
                      })
                    : null;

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
                        data-heatmap-outline={outlined ? "all-yes" : undefined}
                        className={cn(
                          "flex min-h-14 w-full min-w-0 flex-col items-center justify-center rounded-lg border-2 border-transparent px-0.5 py-1 text-center sm:px-1",
                          !fitColumns && "min-w-[4.5rem] sm:min-w-[6rem]",
                          heatmapFillClass(score, maxScore, overlap ?? null),
                          outlined && "border-emerald-950 dark:border-emerald-100",
                        )}
                      >
                        <div className={answered ? "font-bold" : "font-medium text-slate-400"}>
                          {answered ? formatScore(score) : "—"}
                        </div>
                        {answered && overlap ? (
                          <div className="text-[10px] opacity-80">
                            ○{overlap.yesCount} △{overlap.maybeCount}
                          </div>
                        ) : null}
                        {attendance ? (
                          <div className="mt-0.5 max-w-full text-[9px] font-semibold leading-none whitespace-nowrap">
                            {attendance}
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
    </HorizontalScroll>
  );
}

/**
 * Row label for one heatmap clock.
 *
 * A positive duration stays one string (`10:00–11:00`). The previous split
 * put the dash on its own line inside a 3rem column.
 *
 * @param start - Viewer clock, usually `HH:mm`.
 * @param durationMinutes - Slot length. Non-positive values return `start`.
 */
function ClockLines({
  start,
  durationMinutes,
}: {
  start: string;
  durationMinutes?: number;
}) {
  // No length: the row is the start clock only.
  if (!durationMinutes || durationMinutes <= 0) return start;
  return (
    <span data-heatmap-clock="" className="whitespace-nowrap text-[10px]">
      {formatClockRange(start, durationMinutes)}
    </span>
  );
}
