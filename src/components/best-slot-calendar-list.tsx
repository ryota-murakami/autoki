"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatSlotRange } from "@/lib/calendar";
import { useI18n } from "@/lib/i18n/provider";
import { formatScore, overlapAttendanceLabel, type PublicBestSlot } from "@/lib/slots";

type BestSlotCalendarListProps = {
  slots: PublicBestSlot[];
  organizerTimezone: string;
  viewerTimezone: string;
  durationMinutes: number;
  /** True until the organizer confirms a time. Calendar buttons stay on that card. */
  awaitingConfirm?: boolean;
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
  awaitingConfirm = false,
}: BestSlotCalendarListProps) {
  const { t, locale, format: fmt } = useI18n();
  if (slots.length === 0 && !awaitingConfirm) return null;

  if (slots.length === 0) {
    return (
      <p
        className="mt-4 text-sm text-slate-600 dark:text-slate-300"
        data-awaiting-confirm
      >
        {t.calendar.awaitingOrganizer}
      </p>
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
          return (
            <div
              key={slot.slotKey}
              className={`flex min-w-0 flex-col gap-3 rounded-xl border p-4 ${
                slot.everyoneYes
                  ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30"
                  : "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30"
              }`}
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
                  {fmt(t.results.slotCount, {
                    count: formatScore(slot.score),
                    yes: slot.yesCount,
                    maybe: slot.maybeCount,
                  })}
                  {attendance ? ` · ${attendance}` : ""}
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
      </CardContent>
    </Card>
  );
}
