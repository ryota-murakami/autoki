"use client";

import { useI18n } from "@/lib/i18n/provider";
import { CalendarAddActions } from "@/components/calendar-add-actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatLocalizedDate } from "@/lib/dates";
import { fixedClockLabel, type FixedBlock } from "@/lib/fixed-attendance";
import type { SlotOverlap } from "@/lib/slots";

/**
 * Counts and names for a decided-time event.
 *
 * {@link ResultsPageClient} uses this instead of the heatmap when the event
 * was created as attendance, not a slot poll. Names come from
 * {@link SlotOverlap}.
 *
 * @param blocks - Decided times, in organizer order.
 * @param overlaps - One row per block from the results API.
 */
export function FixedAttendanceResults({
  blocks,
  overlaps,
  organizerTimezone,
  viewerTimezone,
  eventId,
  eventUrl,
  title,
}: {
  blocks: FixedBlock[];
  overlaps: SlotOverlap[];
  organizerTimezone: string;
  viewerTimezone: string;
  eventId?: string | null;
  eventUrl?: string;
  title?: string;
}) {
  const { t, locale, format: fmt } = useI18n();
  const copy = t.results.attendance;

  return (
    <div className="space-y-4">
      {blocks.map((block) => {
        const overlap = overlaps.find((item) => item.slotKey === block.slotKey);
        const clocks = fixedClockLabel(block, organizerTimezone, viewerTimezone);
        const columns = [
          { label: copy.yes, names: overlap?.yesNames ?? [], tone: "text-emerald-700 dark:text-emerald-300" },
          { label: copy.no, names: overlap?.noNames ?? [], tone: "text-slate-700 dark:text-slate-200" },
          { label: copy.maybe, names: overlap?.maybeNames ?? [], tone: "text-amber-700 dark:text-amber-300" },
        ];
        return (
          <Card key={block.slotKey}>
            <CardHeader>
              <CardTitle className="text-lg">
                {formatLocalizedDate(block.date, locale)}
                <span className="mt-1 block text-emerald-700 dark:text-emerald-300">
                  {clocks.organizerRange}
                </span>
              </CardTitle>
              {clocks.viewerRange ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {fmt(t.share.fixed.yourTime, { range: clocks.viewerRange })}
                </p>
              ) : null}
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {columns.map((column) => (
                <div key={column.label} className="rounded-xl bg-slate-50 px-3 py-3 dark:bg-slate-900">
                  <p className={`text-sm font-semibold ${column.tone}`}>
                    {column.label}
                    <span className="ml-2 tabular-nums">{column.names.length}</span>
                  </p>
                  {column.names.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{copy.empty}</p>
                  ) : (
                    <ul className="mt-2 space-y-1 text-sm text-slate-800 dark:text-slate-100">
                      {column.names.map((name, nameIndex) => (
                        <li key={`${name}-${nameIndex}`} className="break-words">
                          {name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </CardContent>
            {eventUrl && title ? (
              <div className="px-6 pb-6">
                <CalendarAddActions
                  prominent
                  eventId={eventId ?? null}
                  eventUrl={eventUrl}
                  title={title}
                  slotKey={block.slotKey}
                  organizerTimezone={organizerTimezone}
                  viewerTimezone={viewerTimezone}
                  durationMinutes={Math.max(0, block.endMinutes - block.startMinutes)}
                />
              </div>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}
