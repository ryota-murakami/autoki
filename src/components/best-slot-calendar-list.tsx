"use client";

import { CalendarAddActions } from "@/components/calendar-add-actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatSlotRange } from "@/lib/calendar";
import { useI18n } from "@/lib/i18n/provider";
import { formatScore, type PublicBestSlot } from "@/lib/slots";

type BestSlotCalendarListProps = {
  slots: PublicBestSlot[];
  title: string;
  organizerTimezone: string;
  viewerTimezone: string;
  durationMinutes: number;
  eventId: string;
  eventUrl: string;
};

/**
 * Recommended times with a calendar button on each row.
 *
 * The participant page shows this after an answer is saved. It does not
 * list names. The organizer page uses {@link ResultsOverview} instead,
 * because that view can also confirm a slot.
 *
 * @example
 * ```tsx
 * <BestSlotCalendarList slots={bestSlots} eventId="abc" ... />
 * ```
 */
export function BestSlotCalendarList({
  slots,
  title,
  organizerTimezone,
  viewerTimezone,
  durationMinutes,
  eventId,
  eventUrl,
}: BestSlotCalendarListProps) {
  const { t, format: fmt } = useI18n();
  if (slots.length === 0) return null;

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>{t.results.bestSlots}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {slots.map((slot) => (
          <div
            key={slot.slotKey}
            className={`flex min-w-0 flex-col gap-3 rounded-xl border p-4 ${
              slot.everyoneCanAttend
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
                )}
              </p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                {fmt(t.results.slotCount, {
                  count: formatScore(slot.score),
                  yes: slot.yesCount,
                  maybe: slot.maybeCount,
                })}
                {slot.everyoneCanAttend ? ` · ${t.results.everyoneCanAttend}` : ""}
              </p>
            </div>
            <CalendarAddActions
              eventId={eventId}
              eventUrl={eventUrl}
              title={title}
              slotKey={slot.slotKey}
              organizerTimezone={organizerTimezone}
              viewerTimezone={viewerTimezone}
              durationMinutes={durationMinutes}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
