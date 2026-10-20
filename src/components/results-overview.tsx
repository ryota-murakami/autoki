"use client";

import { useI18n } from "@/lib/i18n/provider";
import { ResultsHeatmap } from "@/components/results-heatmap";
import { ResultsPersonTable } from "@/components/results-person-table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SlotAnswers } from "@/lib/availability";
import {
  bestTimeLabel,
  formatScore,
  type DisplaySlot,
  type SlotOverlap,
} from "@/lib/slots";

type ResultsPerson = {
  id?: string;
  displayName: string;
  answers: SlotAnswers;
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
 * @param bestSlots - Top rows from {@link getBestSlots}.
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
}: {
  organizerTimezone: string;
  displaySlots: DisplaySlot[];
  overlaps: SlotOverlap[];
  bestSlots: SlotOverlap[];
  responses: ResultsPerson[];
  timezone: string;
}) {
  const { t, locale, format: fmt } = useI18n();

  return (
    <>
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>{t.results.bestSlots}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {bestSlots.length === 0 ? (
            <p className="text-sm text-slate-500">{t.results.noResponses}</p>
          ) : (
            bestSlots.map((slot) => (
              <div
                key={slot.slotKey}
                className={`flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                  slot.everyoneCanAttend
                    ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30"
                    : "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30"
                }`}
              >
                <div>
                  <p
                    className="font-semibold text-slate-900 dark:text-slate-100"
                    data-best-time-zone={timezone}
                  >
                    {/* Same viewer mapping as the heatmap, so the list cannot stay on the organizer zone. */}
                    {bestTimeLabel(displaySlots, slot.slotKey, organizerTimezone, timezone)}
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
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  ○ {slot.yesNames.join(" · ") || "—"}
                  {slot.maybeNames.length > 0 ? ` · △ ${slot.maybeNames.join(" · ")}` : ""}
                </p>
              </div>
            ))
          )}
        </CardContent>
      </Card>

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
            everyoneLabel={t.results.everyoneCanAttend}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.results.personTable}</CardTitle>
          <CardDescription>
            ○ {t.results.yesCount} · △ {t.results.maybeCount} · × {t.results.noCount}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ResultsPersonTable
            people={responses}
            displaySlots={displaySlots}
            overlaps={overlaps}
            locale={locale}
          />
        </CardContent>
      </Card>
    </>
  );
}
