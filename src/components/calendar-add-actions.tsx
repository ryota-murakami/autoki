"use client";

import { useMemo } from "react";
import { buttonVariants } from "@/components/ui/button";
import { trackClientEvent } from "@/lib/analytics-client";
import {
  buildIcsEvent,
  calendarAddMetadata,
  calendarDetails,
  downloadIcsFile,
  googleCalendarUrl,
  icsDownloadPath,
  slotIntervalUtc,
} from "@/lib/calendar";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

const actionClass =
  "h-auto min-h-11 w-full whitespace-normal px-4 py-2 text-center leading-snug sm:min-w-56 sm:flex-1";

type CalendarAddActionsProps = {
  eventId: string | null;
  eventUrl: string;
  title: string;
  slotKey: string;
  organizerTimezone: string;
  viewerTimezone: string;
  durationMinutes: number;
  /** Participant confirmed page. The organizer card keeps the quieter outline buttons. */
  prominent?: boolean;
  /** Attendance results. Sits under the yes / no / maybe columns, not beside them. */
  compact?: boolean;
};

/**
 * Google Calendar and .ics actions for one candidate time.
 *
 * The confirmed banner on the organizer results page and the participant
 * page both render this. The Google Calendar link and the demo file
 * button record `calendar_add` in the browser. A real `.ics` link is
 * recorded by the download route, so the count survives the file save.
 * `metadata.type` is `google` or `ics`. A missing event id (the demo)
 * builds the .ics file in the browser.
 *
 * @example
 * ```tsx
 * <CalendarAddActions eventId="abc" slotKey="2026-10-28T18:00" ... />
 * ```
 */
export function CalendarAddActions({
  eventId,
  eventUrl,
  title,
  slotKey,
  organizerTimezone,
  viewerTimezone,
  durationMinutes,
  prominent = false,
  compact = false,
}: CalendarAddActionsProps) {
  const { t, locale } = useI18n();
  const range = useMemo(
    () => slotIntervalUtc(slotKey, organizerTimezone, durationMinutes),
    [slotKey, organizerTimezone, durationMinutes],
  );
  const details = calendarDetails(eventUrl, locale);
  const googleHref = googleCalendarUrl({
    title,
    details,
    start: range.start,
    end: range.end,
    timeZone: viewerTimezone,
  });
  const icsHref = eventId
    ? icsDownloadPath(eventId, range.start, range.end, locale)
    : null;

  const sizing = compact
    ? "h-11 w-auto shrink-0 px-3 sm:w-auto sm:min-w-0 sm:flex-none"
    : actionClass;
  const track = (kind: "google" | "ics") => {
    trackClientEvent(
      "calendar_add",
      calendarAddMetadata({ kind, eventId, slotKey }),
    );
  };

  return (
    <div
      className={cn(
        "flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap",
        compact && "sm:w-auto",
      )}
      data-calendar-emphasis={prominent ? "primary" : "quiet"}
    >
      <a
        href={googleHref}
        target="_blank"
        rel="noopener noreferrer"
        data-calendar="google"
        data-slot-key={slotKey}
        className={cn(
          buttonVariants({
            variant: prominent ? "default" : "outline",
            size: prominent ? "lg" : "sm",
          }),
          sizing,
        )}
        onClick={() => track("google")}
      >
        {t.calendar.addGoogle}
      </a>
      {icsHref ? (
        <a
          href={icsHref}
          download
          data-calendar="ics"
          data-slot-key={slotKey}
          className={cn(
            buttonVariants({ variant: "outline", size: prominent ? "lg" : "sm" }),
            sizing,
          )}
        >
          {t.calendar.downloadIcs}
        </a>
      ) : (
        <button
          type="button"
          data-calendar="ics"
          data-slot-key={slotKey}
          className={cn(
            buttonVariants({ variant: "outline", size: prominent ? "lg" : "sm" }),
            sizing,
          )}
          onClick={() => {
            track("ics");
            downloadIcsFile(
              "autoki.ics",
              buildIcsEvent({
                uid: `demo-${slotKey}@autoki.app`,
                title,
                details,
                eventUrl,
                start: range.start,
                end: range.end,
              }),
            );
          }}
        >
          {t.calendar.downloadIcs}
        </button>
      )}
    </div>
  );
}
