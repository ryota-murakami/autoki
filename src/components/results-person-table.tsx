import { HorizontalScroll, horizontalScrollClass } from "@/components/horizontal-scroll";
import { formatLocalizedDateShort } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/messages";
import type { SlotAnswers } from "@/lib/availability";
import { isUnansweredAddedSlot, type DisplaySlot, type SlotOverlap } from "@/lib/slots";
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
  addedAtBySlot,
  scrollHint,
}: {
  people: PersonRow[];
  displaySlots: DisplaySlot[];
  overlaps: SlotOverlap[];
  locale: Locale;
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

  return (
    <HorizontalScroll hint={scrollHint} className={horizontalScrollClass()}>
      <table className="min-w-max border-collapse text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 z-20 min-w-[4.5rem] bg-white px-2 py-2 text-left font-medium text-slate-500 dark:bg-slate-950">
              {"\u00a0"}
            </th>
            {displaySlots.map((slot) => (
              <th
                key={slot.slotKey}
                className={cn(
                  "min-w-[3.5rem] px-1 py-2 text-center text-[10px] font-semibold leading-tight text-slate-700 dark:text-slate-200",
                  yesKeys.has(slot.slotKey) && "bg-emerald-50 dark:bg-emerald-950/40",
                  maybeKeys.has(slot.slotKey) && "bg-amber-50 dark:bg-amber-950/40",
                )}
              >
                <div>{formatLocalizedDateShort(slot.viewerDate, locale)}</div>
                <div>{slot.viewerTime}</div>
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
