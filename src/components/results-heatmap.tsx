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
 * includes たぶん is amber and has no border. The sticky time column is
 * wide enough for one 14px line (`20:00–21:00`). Extra days scroll, and
 * the hint shows when the last day would otherwise sit past the edge.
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
  displaySlots: readonly DisplaySlot[];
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

  return (
    <HorizontalScroll
      hint={scrollHint}
      className={cn(
        "w-full min-w-0 max-w-full py-1",
        // overflow-y must be hidden. `overflow-x: auto` alone computes
        // overflow-y to auto, and a 1px ring used to open a scrollbar that
        // clipped the last day column at 390px.
        horizontalScrollClass(),
      )}
    >
      <table className="w-full min-w-max border-collapse text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-20 min-w-[7rem] bg-white px-1 py-2 text-left font-medium text-slate-500 dark:text-slate-400 dark:bg-slate-950">
              {"\u00a0"}
            </th>
              {grid.days.map((day) => (
                <th
                  key={day}
                  className="min-w-[6rem] whitespace-nowrap px-1 py-2 text-center text-sm font-semibold leading-5 text-slate-800 [overflow-wrap:normal] dark:text-slate-100"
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
                  className="sticky left-0 z-10 min-w-[7rem] whitespace-nowrap bg-white px-1 py-1 text-left font-semibold text-slate-800 dark:bg-slate-950 dark:text-slate-100"
                >
                  <ClockLines start={time} durationMinutes={durationMinutes} />
                </th>
                {grid.days.map((day) => {
                  const display = grid.at(day, time);
                  if (!display) {
                    return (
                      <td key={day} className="px-0.5 py-0.5">
                        <div className="min-h-[4.75rem] min-w-[6rem] rounded-lg bg-slate-50 dark:bg-slate-900/60" />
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
                        data-heatmap-unanswered={answered ? undefined : ""}
                        className={cn(
                          "flex min-h-[4.75rem] w-full min-w-[6rem] flex-col items-center justify-center rounded-lg border-2 px-1 py-1 text-center text-sm sm:px-1.5",
                          answered
                            ? cn(
                                "border-transparent",
                                heatmapFillClass(score, maxScore, overlap!),
                                outlined && "border-emerald-950 dark:border-emerald-100",
                              )
                            : "border-dashed border-slate-400 text-slate-600 [background-image:repeating-linear-gradient(135deg,rgb(241_245_249)_0_6px,rgb(226_232_240)_6px_12px)] dark:border-slate-500 dark:text-slate-300 dark:[background-image:repeating-linear-gradient(135deg,var(--color-slate-900)_0_6px,var(--color-slate-800)_6px_12px)]",
                        )}
                      >
                        <div
                          className={
                            answered
                              ? "text-sm font-bold leading-5"
                              : "text-sm font-semibold leading-5 text-slate-700 dark:text-slate-100"
                          }
                        >
                          {answered ? formatScore(score) : "—"}
                        </div>
                        {answered && overlap ? (
                          <div className="whitespace-nowrap text-sm leading-5 [overflow-wrap:normal]">
                            ○{overlap.yesCount} △{overlap.maybeCount}
                          </div>
                        ) : null}
                        {attendance ? (
                          <div
                            data-heatmap-attendance=""
                            className="mt-0.5 max-w-full shrink-0 whitespace-nowrap text-sm font-semibold leading-5 [overflow-wrap:normal]"
                          >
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
 * A positive duration stays one 14px string (`10:00–11:00`).
 * `overflow-wrap: normal` keeps the root `anywhere` rule from breaking `20:00`.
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
    <span
      data-heatmap-clock=""
      className="whitespace-nowrap text-sm font-semibold leading-5 [overflow-wrap:normal]"
    >
      {formatClockRange(start, durationMinutes)}
    </span>
  );
}
