"use client";

import { useI18n } from "@/lib/i18n/provider";
import { ResultsHeatmap } from "@/components/results-heatmap";
import { ResultsPersonTable } from "@/components/results-person-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SlotAnswers } from "@/lib/availability";
import { formatSlotRange } from "@/lib/calendar";
import {
  attendanceTotals,
  bestTimeLabel,
  bestWindowsAreTied,
  formatScore,
  mergeConsecutiveBestSlots,
  overlapAttendanceLabel,
  recommendationSurface,
  type DisplaySlot,
  type SlotOverlap,
} from "@/lib/slots";

type ResultsPerson = {
  id?: string;
  displayName: string;
  answers: SlotAnswers;
  createdAt?: string;
};

/**
 * Best times, heatmap, and per-person table from the organizer results page.
 *
 * {@link ResultsPageClient} renders this under the share link. {@link DemoExperience}
 * renders the same cards after a local submit so the visitor sees their own
 * name on the heatmap without an event id.
 *
 * @param organizerTimezone - Zone the slot keys were written in.
 * @param timezone - Zone selected in "show times in".
 * @param bestSlots - Top rows from {@link getBestSlots}. Consecutive rows with the same people are merged.
 * @param hideLead - Drop the first window when {@link ConfirmNextStep} already shows it.
 * @example
 * ```tsx
 * <ResultsOverview organizerTimezone="Asia/Tokyo" timezone="Asia/Tokyo" ... />
 * ```
 */
export function ResultsOverview({
  organizerTimezone,
  displaySlots,
  overlaps,
  bestSlots,
  responses,
  timezone,
  calendar,
  confirm,
  addedAtBySlot,
  allowMaybe = true,
  hideLead = false,
}: {
  organizerTimezone: string;
  displaySlots: DisplaySlot[];
  overlaps: SlotOverlap[];
  bestSlots: SlotOverlap[];
  responses: ResultsPerson[];
  timezone: string;
  calendar?: {
    durationMinutes: number;
  };
  confirm?: {
    confirmedSlot: string | null;
    pendingSlot: string | null;
    error: string | null;
    onConfirm: (slotKey: string) => void;
  };
  addedAtBySlot?: Record<string, string>;
  /** False hides the maybe half-point from the score line. △ names stay. */
  allowMaybe?: boolean;
  /** True when the hero already shows the first window, so this list must not repeat it. */
  hideLead?: boolean;
}) {
  const { t, locale, format: fmt } = useI18n();
  const duration = calendar?.durationMinutes ?? 60;
  const windows = mergeConsecutiveBestSlots(bestSlots, duration);
  // The hero owns window 0. An empty remainder means there is no second time to list.
  const shown = hideLead ? windows.slice(1) : windows;
  // Same score and yes count stay equal. Key order does not pick a winner.
  const tied = bestWindowsAreTied(shown);

  return (
    <>
      {hideLead && shown.length === 0 ? null : (
      <Card id="best-slots" className="mb-6 scroll-mt-24">
        <CardHeader>
          <CardTitle>{t.results.bestSlots}</CardTitle>
          {confirm ? (
            <CardDescription>
              {confirm.confirmedSlot ? t.calendar.confirmedListHint : t.calendar.listHint}
            </CardDescription>
          ) : null}
          {confirm?.error ? (
            <p className="text-sm text-red-600 dark:text-red-400">{confirm.error}</p>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3">
          {shown.length === 0 ? (
            <p className="text-sm text-slate-500">{t.results.noResponses}</p>
          ) : (
            shown.map((slot, index) => {
              const isConfirmed = confirm?.confirmedSlot === slot.slotKey;
              const isPending = confirm?.pendingSlot === slot.slotKey;
              // A unique top row matches the hero. A tie keeps every row the same size.
              const isPrimaryChoice =
                Boolean(confirm) && !confirm?.confirmedSlot && !hideLead && !tied && index === 0;
              const attendance = overlapAttendanceLabel(slot, {
                allYes: t.results.everyoneCanAttend,
                includingMaybe: t.results.everyoneMaybe,
              });
              const totals = attendance ? attendanceTotals(slot) : null;
              const headcount = totals ? fmt(t.results.headcount, totals) : "";
              return (
                <div
                  key={slot.slotKey}
                  data-recommendation-tone={
                    isConfirmed ? "confirmed" : slot.everyoneYes ? "all-yes" : slot.everyoneCanAttend ? "maybe" : "other"
                  }
                  className={`flex min-w-0 flex-col gap-3 rounded-xl border p-4 ${recommendationSurface(slot, isConfirmed)}`}
                >
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p
                        className="break-words font-semibold text-slate-900 dark:text-slate-100"
                        data-best-time-zone={timezone}
                      >
                        {/* Same instant as the heatmap, plus the slot length a confirmed hold will use. */}
                        {calendar
                          ? formatSlotRange(
                              slot.slotKey,
                              organizerTimezone,
                              timezone,
                              slot.spanMinutes,
                              locale,
                            )
                          : bestTimeLabel(
                              displaySlots,
                              slot.slotKey,
                              organizerTimezone,
                              timezone,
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
                        {slot.unansweredCount > 0
                          ? ` · ${fmt(t.results.candidates.unansweredCount, { count: slot.unansweredCount })}`
                          : ""}
                        {isConfirmed ? ` · ${t.calendar.confirmed}` : ""}
                      </p>
                    </div>
                    <p className="min-w-0 break-words text-sm text-slate-600 dark:text-slate-300">
                      ○ {slot.yesNames.join(" · ") || "—"}
                      {slot.maybeNames.length > 0 ? ` · △ ${slot.maybeNames.join(" · ")}` : ""}
                    </p>
                  </div>
                  {confirm ? (
                    isConfirmed ? (
                      <p
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white sm:w-auto"
                        data-confirmed-state=""
                      >
                        {t.calendar.confirmedState}
                      </p>
                    ) : (
                      <Button
                        type="button"
                        variant={isPrimaryChoice ? "default" : "outline"}
                        size={isPrimaryChoice ? "lg" : "sm"}
                        className={
                          isPrimaryChoice
                            ? "w-full"
                            : "h-auto min-h-11 w-full whitespace-normal border-2 border-emerald-700 bg-white font-semibold text-emerald-800 hover:bg-emerald-50 sm:w-auto dark:border-emerald-300 dark:bg-slate-950 dark:text-emerald-200 dark:hover:bg-emerald-950"
                        }
                        disabled={confirm.pendingSlot !== null}
                        data-confirm-slot={slot.slotKey}
                        data-confirm-primary={isPrimaryChoice ? "" : undefined}
                        onClick={() => confirm.onConfirm(slot.slotKey)}
                      >
                        {isPending
                          ? t.calendar.confirming
                          : confirm.confirmedSlot
                            ? t.calendar.confirmChange
                            : t.calendar.confirm}
                      </Button>
                    )
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
      )}

      <Card className="mb-6 min-w-0">
        <CardHeader>
          <CardTitle>{t.results.heatmap}</CardTitle>
          <CardDescription>{t.results.heatmapHint}</CardDescription>
        </CardHeader>
        <CardContent className="min-w-0">
          <ResultsHeatmap
            displaySlots={displaySlots}
            overlaps={overlaps}
            locale={locale}
            durationMinutes={duration}
            everyoneYesLabel={t.results.everyoneCanAttend}
            everyoneMaybeLabel={t.results.everyoneMaybe}
            scrollHint={t.results.scrollHint}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.results.personTable}</CardTitle>
          <CardDescription>
            ○ {t.results.yesCount} · △ {t.results.maybeCount} · × {t.results.noCount} · — {t.results.unanswered}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ResultsPersonTable
            people={responses}
            displaySlots={displaySlots}
            overlaps={overlaps}
            locale={locale}
            durationMinutes={duration}
            addedAtBySlot={addedAtBySlot}
            scrollHint={t.results.scrollHint}
          />
        </CardContent>
      </Card>
    </>
  );
}
