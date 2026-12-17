import { HorizontalScroll, horizontalScrollClass } from "@/components/horizontal-scroll";
import { formatLocalizedDateShort } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/messages";
import type { SlotAnswers } from "@/lib/availability";
import { formatClockRange, isUnansweredAddedSlot, type DisplaySlot, type SlotOverlap } from "@/lib/slots";
import { cn } from "@/lib/utils";

type PersonRow = {
  id?: string;
  displayName: string;
  answers: SlotAnswers;
  createdAt?: string;
};

function mark(state: SlotAnswers[string] | undefined, unanswered: boolean): string {
  if (state === "yes") return "○";
  if (state === "maybe") return "△";
  // Explicit 未回答, or a slot added after they answered.
  if (state === "unanswered" || unanswered) return "—";
  return "×";
}

/**
 * Who is yes / maybe / no on each slot, in the viewer timezone.
 *
 * Columns stay wide enough for one line (`12/8 (火) 10:00–11:00`) from
 * the `sm` breakpoint up, and for the date over the full clock range on a
 * narrower screen. The range is never split at the dash. Extra columns scroll.
 *
 * @param people - Responses from the results API.
 * @param displaySlots - Same order as the heatmap columns.
 * @param overlaps - Used to tint all-yes and maybe-including columns.
 * @param scrollHint - Shown only when the table overflows.
 */
export function ResultsPersonTable({
  people,
  displaySlots,
  overlaps,
  locale,
  durationMinutes,
  addedAtBySlot,
  scrollHint,
}: {
  people: PersonRow[];
  displaySlots: readonly DisplaySlot[];
  overlaps: SlotOverlap[];
  locale: Locale;
  durationMinutes?: number;
  addedAtBySlot?: Record<string, string>;
  scrollHint: string;
}) {
  const yesKeys = new Set(
    overlaps.filter((slot) => slot.everyoneYes).map((slot) => slot.slotKey),
  );
  const maybeKeys = new Set(
    overlaps
      .filter((slot) => slot.everyoneCanAttend && !slot.everyoneYes)
      .map((slot) => slot.slotKey),
  );

  // Name column is 6rem. Each slot column is `--slot-col`: 7rem while the
  // header stacks a 14px date over `20:00–21:00`, 14rem once they share one line.
  const columnCount = displaySlots.length;

  return (
    <HorizontalScroll hint={scrollHint} className={horizontalScrollClass()}>
      <table
        data-person-table=""
        className="w-full table-fixed border-collapse text-sm [--slot-col:7rem] sm:[--slot-col:14rem]"
        style={{
          minWidth: `max(100%, calc(6rem + ${columnCount} * var(--slot-col)))`,
        }}
      >
        <thead>
          <tr>
            <th className="sticky left-0 z-20 w-24 min-w-24 bg-white px-2 py-2 text-left font-medium text-slate-500 dark:text-slate-400 dark:bg-slate-950">
              {"\u00a0"}
            </th>
            {displaySlots.map((slot) => (
              <th
                key={slot.slotKey}
                data-slot-column=""
                className={cn(
                  "whitespace-nowrap px-1 py-2 text-center text-sm font-semibold leading-5 text-slate-800 [overflow-wrap:normal] dark:text-slate-100",
                  yesKeys.has(slot.slotKey) && "bg-emerald-50 dark:bg-emerald-950/40",
                  maybeKeys.has(slot.slotKey) && "bg-amber-50 dark:bg-amber-950/40",
                )}
              >
                <SlotColumnHeading
                  date={formatLocalizedDateShort(slot.viewerDate, locale)}
                  clock={slotClockLabel(slot.viewerTime, durationMinutes)}
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map((person) => (
            <tr key={person.id ?? person.displayName} className="border-t border-slate-100 dark:border-slate-800">
              <th className="sticky left-0 z-10 bg-white px-2 py-2 text-left text-sm font-medium text-slate-800 dark:bg-slate-950 dark:text-slate-100">
                {person.displayName}
              </th>
              {displaySlots.map((slot) => {
                const state = person.answers[slot.slotKey];
                const unanswered =
                  state === "unanswered" ||
                  isUnansweredAddedSlot(
                    slot.slotKey,
                    person.answers,
                    person.createdAt,
                    addedAtBySlot,
                  );
                return (
                  <td
                    key={slot.slotKey}
                    data-answer-state={
                      state === "yes" || state === "maybe" || state === "no"
                        ? state
                        : unanswered
                          ? "unanswered"
                          : "no"
                    }
                    className={cn(
                      "px-1 py-2 text-center text-sm font-semibold",
                      state === "yes" && "text-emerald-700 dark:text-emerald-300",
                      state === "maybe" && "text-amber-700 dark:text-amber-300",
                      (state === undefined || state === "no" || unanswered) &&
                        "text-slate-400",
                      yesKeys.has(slot.slotKey) && "bg-emerald-50/80 dark:bg-emerald-950/20",
                      maybeKeys.has(slot.slotKey) && "bg-amber-50/80 dark:bg-amber-950/20",
                    )}
                  >
                    {mark(state, unanswered)}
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
 * Date and clock for one person-table column.
 *
 * From the `sm` breakpoint up, the two spans sit on one line
 * (`12/8 (火) 10:00–11:00`). Narrower screens stack the date over the
 * full range. `whitespace-nowrap` keeps the clock from breaking at the dash.
 *
 * @param date - Short day from {@link formatLocalizedDateShort}.
 * @param clock - `HH:mm–HH:mm`, a start clock, or `""` when the slot has no time.
 */
function SlotColumnHeading({ date, clock }: { date: string; clock: string }) {
  return (
    <span
      data-slot-heading=""
      className="inline-flex flex-col items-center whitespace-nowrap sm:flex-row sm:gap-1"
    >
      <span data-slot-date="">{date}</span>
      {/* An empty clock would paint a blank second line. `:empty` hides it. */}
      <span
        data-slot-clock=""
        className="whitespace-nowrap text-sm font-semibold leading-5 [overflow-wrap:normal] empty:hidden"
      >
        {clock}
      </span>
    </span>
  );
}

/**
 * Clock text for {@link SlotColumnHeading}.
 *
 * A positive duration becomes `10:00–11:00`. Zero, missing, or a label that
 * is not `HH:mm` (such as 朝) stays as written.
 *
 * @param start - Viewer clock, usually `HH:mm`.
 * @param durationMinutes - Slot length. Non-positive values return `start`.
 * @returns The range, or `start` when there is nothing to add.
 */
function slotClockLabel(start: string, durationMinutes?: number): string {
  // No length: the cell is the start clock only.
  if (!durationMinutes || durationMinutes <= 0) return start;
  return formatClockRange(start, durationMinutes);
}
