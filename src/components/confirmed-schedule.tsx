"use client";

import { CalendarAddActions } from "@/components/calendar-add-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatSlotRange } from "@/lib/calendar";
import { useI18n } from "@/lib/i18n/provider";

type ConfirmedScheduleProps = {
  title: string;
  slotKey: string;
  organizerTimezone: string;
  viewerTimezone: string;
  durationMinutes: number;
  eventId: string | null;
  eventUrl: string;
  onClear?: () => void;
  clearDisabled?: boolean;
};

/**
 * Confirmed hold plus calendar buttons.
 *
 * Shown at the top of the participant page once the organizer picks a
 * time, and again on the organizer results page. `onClear` is only passed
 * for the organizer.
 *
 * @example
 * ```tsx
 * <ConfirmedSchedule title="定例" slotKey="2026-10-28T18:00" ... />
 * ```
 */
export function ConfirmedSchedule({
  title,
  slotKey,
  organizerTimezone,
  viewerTimezone,
  durationMinutes,
  eventId,
  eventUrl,
  onClear,
  clearDisabled,
}: ConfirmedScheduleProps) {
  const { t, locale } = useI18n();
  const label = formatSlotRange(
    slotKey,
    organizerTimezone,
    viewerTimezone,
    durationMinutes,
    locale,
  );

  return (
    <Card
      data-confirmed-banner
      className="mb-6 border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40"
    >
      <CardHeader>
        <CardTitle className="text-lg">{t.calendar.confirmedTitle}</CardTitle>
        <p className="break-words text-base font-semibold text-slate-900 dark:text-slate-100">
          {title}
        </p>
        <p className="break-words text-sm text-slate-700 dark:text-slate-300" data-confirmed-label>
          {label}
        </p>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-3">
        <CalendarAddActions
          eventId={eventId}
          eventUrl={eventUrl}
          title={title}
          slotKey={slotKey}
          organizerTimezone={organizerTimezone}
          viewerTimezone={viewerTimezone}
          durationMinutes={durationMinutes}
        />
        {onClear ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full sm:w-auto"
            disabled={clearDisabled}
            onClick={onClear}
          >
            {t.calendar.clear}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
