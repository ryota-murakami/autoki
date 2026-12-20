"use client";

import { type ReactNode } from "react";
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

type RecommendationConfirm = {
  confirmedSlot: string | null;
  pendingSlot: string | null;
  error: string | null;
  onConfirm: (slotKey: string) => void;
};

/**
 * Recommended times and the confirm action, in one card.
 *
 * {@link ResultsPageClient} renders this above the guide. {@link ResultsOverview}
 * renders it for the demo, which has no confirm handler. A tie keeps every
 * row the same size: slot order is not a winner. After a time is chosen,
 * `afterRows` holds calendar and clear so a second card does not repeat the time.
 *
 * @param organizerTimezone - Zone the slot keys were written in.
 * @param timezone - Zone selected in "show times in".
 * @param bestSlots - Top rows from {@link getBestSlots}. Consecutive rows with the same people are merged.
 * @param confirm - Organizer handler. Omitted on the demo and for participants.
 * @param afterRows - Confirmed actions. Rendered under the rows, inside this card.
 * @example
 * ```tsx
 * <RecommendationCard organizerTimezone="Asia/Tokyo" timezone="Asia/Tokyo" bestSlots={[]} displaySlots={[]} />
 * ```
 */
export function RecommendationCard({
  organizerTimezone,
  displaySlots,
  bestSlots,
  timezone,
  calendar,
  confirm,
  allowMaybe = true,
  afterRows = null,
  onShowWeek,
}: {
  organizerTimezone: string;
  displaySlots: readonly DisplaySlot[];
  bestSlots: SlotOverlap[];
  timezone: string;
  calendar?: {
    durationMinutes: number;
  };
  confirm?: RecommendationConfirm;
  /** False hides the maybe half-point from the score line. △ names stay. */
  allowMaybe?: boolean;
  /** Confirmed share and calendar. Null until a time is chosen. */
  afterRows?: ReactNode;
  /**
   * Jump the heatmap to the week of this slot. Omitted on events of two
   * weeks or less, so those rows stay the current markup.
   */
  onShowWeek?: (slotKey: string) => void;
}) {
  const { t, locale, format: fmt } = useI18n();
  const duration = calendar?.durationMinutes ?? 60;
  const windows = mergeConsecutiveBestSlots(bestSlots, duration);
  // Same score and yes count stay equal. Key order does not pick a winner.
  const tied = bestWindowsAreTied(windows);

  return (
    <Card id="best-slots" className="mb-6 scroll-mt-24">
      <CardHeader>
        <CardTitle>{t.results.bestSlots}</CardTitle>
        {confirm && !confirm.confirmedSlot && windows.length > 0 ? (
          <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{t.calendar.nextHint}</p>
        ) : null}
        {confirm?.error ? (
          <p className="text-sm text-red-600 dark:text-red-400">{confirm.error}</p>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {windows.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.results.noResponses}</p>
        ) : (
          windows.map((slot, index) => {
            const isConfirmed = confirm?.confirmedSlot === slot.slotKey;
            const isPending = confirm?.pendingSlot === slot.slotKey;
            // A unique top row is the one confirm. A tie keeps every row the same size.
            const isPrimaryChoice =
              Boolean(confirm) && !confirm?.confirmedSlot && !tied && index === 0;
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
                    {onShowWeek ? (
                      <button
                        type="button"
                        data-show-week={slot.slotKey}
                        className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-300"
                        onClick={() => onShowWeek(slot.slotKey)}
                      >
                        {t.weeks.show}
                      </button>
                    ) : null}
                  </div>
                  <p className="min-w-0 break-words text-sm text-slate-600 dark:text-slate-300">
                    ○ {slot.yesNames.join(" · ") || "—"}
                    {slot.maybeNames.length > 0 ? ` · △ ${slot.maybeNames.join(" · ")}` : ""}
                  </p>
                </div>
                {confirm ? (
                  isConfirmed ? (
                    <p
                      className="inline-flex min-h-9 w-fit items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 px-3 text-sm font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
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
        {afterRows}
      </CardContent>
    </Card>
  );
}

/**
 * Best times, heatmap, and per-person table from the organizer results page.
 *
 * {@link ResultsPageClient} renders the heatmap half under the share link and
 * puts {@link RecommendationCard} above the guide. {@link DemoExperience}
 * renders both, so a local submit still shows the visitor's name.
 *
 * @param organizerTimezone - Zone the slot keys were written in.
 * @param timezone - Zone selected in "show times in".
 * @param bestSlots - Top rows from {@link getBestSlots}. Consecutive rows with the same people are merged.
 * @param omitRecommendations - True when the page already rendered {@link RecommendationCard}.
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
  omitRecommendations = false,
}: {
  organizerTimezone: string;
  displaySlots: readonly DisplaySlot[];
  overlaps: SlotOverlap[];
  bestSlots: SlotOverlap[];
  responses: ResultsPerson[];
  timezone: string;
  calendar?: {
    durationMinutes: number;
  };
  confirm?: RecommendationConfirm;
  addedAtBySlot?: Record<string, string>;
  /** False hides the maybe half-point from the score line. △ names stay. */
  allowMaybe?: boolean;
  /** True when the recommendation card is already on the page. */
  omitRecommendations?: boolean;
}) {
  const { t, locale } = useI18n();
  const duration = calendar?.durationMinutes ?? 60;

  return (
    <>
      {omitRecommendations ? null : (
        <RecommendationCard
          organizerTimezone={organizerTimezone}
          displaySlots={displaySlots}
          bestSlots={bestSlots}
          timezone={timezone}
          calendar={calendar}
          confirm={confirm}
          allowMaybe={allowMaybe}
        />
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

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>{t.results.personTable}</CardTitle>
          <CardDescription>
            ○ {t.results.yesCount} · △ {t.results.maybeCount} · × {t.results.noCount} · — {t.results.unanswered}
          </CardDescription>
        </CardHeader>
        <CardContent className="min-w-0">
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
