"use client";

import { CalendarAddActions } from "@/components/calendar-add-actions";
import { EventShareActions } from "@/components/event-share-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatSlotRange } from "@/lib/calendar";
import { confirmedInvite } from "@/lib/confirm-next";
import { formatMessage } from "@/lib/i18n/messages";
import { useI18n } from "@/lib/i18n/provider";
import { confirmedEventShareUrl } from "@/lib/share-links";
import { useWindowOrigin } from "@/lib/use-window-origin";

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
  /** Public event path. Only the organizer results page passes this. */
  tellParticipants?: {
    path: string;
  };
  /**
   * Render the share and calendar actions without a second card.
   * The recommendation row already shows the time.
   */
  embedded?: boolean;
};

/**
 * Confirmed hold plus calendar buttons.
 *
 * Shown at the top of the participant page once the organizer picks a
 * time. The organizer results page passes `embedded` so these actions sit
 * in the recommendation card instead of repeating the time. `onClear` and
 * `tellParticipants` are only passed for the organizer. Participants
 * still get the calendar buttons.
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
  tellParticipants,
  embedded = false,
}: ConfirmedScheduleProps) {
  const { t, locale } = useI18n();
  const origin = useWindowOrigin();
  const label = formatSlotRange(
    slotKey,
    organizerTimezone,
    viewerTimezone,
    durationMinutes,
    locale,
  );
  const shareText = formatMessage(
    title.trim() ? t.calendar.decidedShareText : t.calendar.decidedShareTextPlain,
    { title, when: label },
  );
  const invite = tellParticipants
    ? confirmedInvite({
        title,
        whenLabel: label,
        url: confirmedEventShareUrl(origin, tellParticipants.path, "copy"),
        withTitle: t.calendar.decidedInviteWithTitle,
        plain: t.calendar.decidedInvite,
      })
    : "";

  const actions = (
    <>
      {tellParticipants ? (
        <div className="space-y-3" data-tell-participants>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.calendar.tellTitle}
            </p>
            <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">
              {t.calendar.tellHint}
            </p>
          </div>
          <EventShareActions
            path={tellParticipants.path}
            title={title}
            purpose="confirm"
            placement="confirm"
            messages={{
              shareText,
              invite,
              inviteLabel: t.calendar.decidedInviteLabel,
            }}
          />
        </div>
      ) : null}
      <div className="space-y-2">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t.calendar.calendarTitle}
        </p>
        <CalendarAddActions
          eventId={eventId}
          eventUrl={eventUrl}
          title={title}
          slotKey={slotKey}
          organizerTimezone={organizerTimezone}
          viewerTimezone={viewerTimezone}
          durationMinutes={durationMinutes}
          // The organizer's primary action is the paste above. Participants land here to save the time.
          prominent={!tellParticipants}
        />
      </div>
      {onClear ? (
        <div className="mt-1 border-t border-emerald-200 pt-4 dark:border-emerald-900">
          <Button
            type="button"
            variant="ghost"
            className="h-11 text-slate-600 dark:text-slate-300"
            disabled={clearDisabled}
            onClick={onClear}
          >
            {t.calendar.clear}
          </Button>
        </div>
      ) : null}
    </>
  );

  // The recommendation row already shows the time. Keep clear and calendar under it.
  if (embedded) {
    return (
      <div
        id="confirmed-schedule"
        tabIndex={-1}
        data-confirmed-banner
        className="flex min-w-0 scroll-mt-20 flex-col gap-5 pt-2 outline-none"
      >
        {actions}
      </div>
    );
  }

  return (
    <Card
      id="confirmed-schedule"
      tabIndex={-1}
      data-confirmed-banner
      className={`${onClear ? "mb-12" : "mb-6"} scroll-mt-20 border-emerald-300 bg-emerald-50 outline-none dark:border-emerald-800 dark:bg-emerald-950/40`}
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
      <CardContent className="flex min-w-0 flex-col gap-5">{actions}</CardContent>
    </Card>
  );
}
