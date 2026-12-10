"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatSlotRange } from "@/lib/calendar";
import { useI18n } from "@/lib/i18n/provider";
import {
  attendanceTotals,
  formatScore,
  overlapAttendanceLabel,
  recommendationSurface,
  type PublicBestSlot,
} from "@/lib/slots";

type BestSlotCalendarListProps = {
  slots: PublicBestSlot[];
  organizerTimezone: string;
  viewerTimezone: string;
  durationMinutes: number;
  /** False scores and labels the row from Yes only. */
  allowMaybe?: boolean;
  /** True until the organizer confirms a time. Calendar buttons stay on that card. */
  awaitingConfirm?: boolean;
  /** Score-0 slots the highlights route kept out of `slots`. */
  untouchedSlotKeys?: string[];
  /**
   * True on a long poll with too many untouched clocks to list.
   * A two-week event leaves this off and keeps the joined sentence.
   */
  summarizeUntouched?: boolean;
};

/**
 * Recommended times for someone who already answered.
 *
 * {@link SharePageClient} shows this under the saved-answer card. It does
 * not list names and it does not offer a calendar hold: that appears only
 * on {@link ConfirmedSchedule} after the organizer confirms.
 *
 * @example
 * ```tsx
 * <BestSlotCalendarList slots={bestSlots} awaitingConfirm ... />
 * ```
 */
export function BestSlotCalendarList({
  slots,
  organizerTimezone,
  viewerTimezone,
  durationMinutes,
  allowMaybe = true,
  awaitingConfirm = false,
  untouchedSlotKeys = [],
  summarizeUntouched = false,
}: BestSlotCalendarListProps) {
  const { t, locale, format: fmt } = useI18n();
  // A 100-day poll would otherwise format every grey cell into one paragraph.
  const untouchedNote =
    untouchedSlotKeys.length === 0 ? null : summarizeUntouched ? (
      <p
        className="text-sm leading-6 text-slate-600 dark:text-slate-300"
        data-untouched-candidates
        data-untouched-summary=""
      >
        {fmt(t.results.untouchedCandidatesCount, { count: untouchedSlotKeys.length })}
      </p>
    ) : (
      <p className="text-sm leading-6 text-slate-600 dark:text-slate-300" data-untouched-candidates>
        {fmt(t.results.untouchedCandidates, {
          times: untouchedSlotKeys
            .map((key) =>
              formatSlotRange(key, organizerTimezone, viewerTimezone, durationMinutes, locale),
            )
            .join(" · "),
        })}
      </p>
    );
  if (slots.length === 0 && !awaitingConfirm && !untouchedNote) return null;

  if (slots.length === 0) {
    return (
      <>
        {awaitingConfirm ? (
          <p
            className="mt-4 text-sm text-slate-600 dark:text-slate-300"
            data-awaiting-confirm
          >
            {t.calendar.awaitingOrganizer}
          </p>
        ) : null}
        {untouchedNote}
      </>
    );
  }

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>{t.results.bestSlots}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {slots.map((slot) => {
          const attendance = overlapAttendanceLabel(slot, {
            allYes: t.results.everyoneCanAttend,
            includingMaybe: t.results.everyoneMaybe,
          });
          const totals = attendance ? attendanceTotals(slot) : null;
          const headcount = totals ? fmt(t.results.headcount, totals) : "";
          return (
            <div
              key={slot.slotKey}
              data-recommendation-tone={slot.everyoneYes ? "all-yes" : slot.everyoneCanAttend ? "maybe" : "other"}
              className={`flex min-w-0 flex-col gap-3 rounded-xl border p-4 ${recommendationSurface(slot)}`}
            >
              <div className="min-w-0">
                <p className="break-words font-semibold text-slate-900 dark:text-slate-100">
                  {formatSlotRange(
                    slot.slotKey,
                    organizerTimezone,
                    viewerTimezone,
                    durationMinutes,
                    locale,
                  )}
                </p>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                  {allowMaybe
                    ? fmt(t.results.slotCount, {
                        count: formatScore(slot.score),
                        yes: slot.yesCount,
                        maybe: slot.maybeCount,
                      })
                    : fmt(t.results.slotCountYes, {
                        count: formatScore(slot.score),
                        yes: slot.yesCount,
                      })}
                  {attendance ? ` · ${attendance}${headcount}` : ""}
                </p>
              </div>
            </div>
          );
        })}
        {awaitingConfirm ? (
          <p className="text-sm text-slate-600 dark:text-slate-300" data-awaiting-confirm>
            {t.calendar.awaitingOrganizer}
          </p>
        ) : null}
        {untouchedNote}
      </CardContent>
    </Card>
  );
}
