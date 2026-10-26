"use client";

import { useI18n } from "@/lib/i18n/provider";
import { AvailabilityGrid } from "@/components/availability-grid";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { countAnsweredSlots, type SlotAnswers } from "@/lib/availability";
import type { DisplaySlot } from "@/lib/slots";

/**
 * The invitee answer form: name, timezone, and the yes / maybe / no grid.
 *
 * Untapped cells start grey (未回答). 不可 is only what someone taps to.
 *
 * {@link SharePageClient} posts this to the API. {@link DemoExperience} uses
 * the same form and keeps the submission in memory, so the demo cannot drift
 * into a lookalike grid.
 *
 * @param eventTitle - Event name shown above the form.
 * @param organizerTimezone - Zone label in the legend. Slot keys stay in this zone.
 * @param displaySlots - Grid cells already mapped into the viewer's zone.
 * @param onSubmit - Parent validates and either saves or, on the demo, renders results.
 * @example
 * ```tsx
 * <AvailabilityAnswerForm eventTitle="忘年会" ... />
 * ```
 */
export function AvailabilityAnswerForm({
  eventTitle,
  organizerTimezone,
  displaySlots,
  displayName,
  onDisplayNameChange,
  timezone,
  onTimezoneChange,
  answers,
  onAnswersChange,
  submitting,
  error,
  submitLabel,
  onSubmit,
}: {
  eventTitle: string;
  organizerTimezone: string;
  displaySlots: DisplaySlot[];
  displayName: string;
  onDisplayNameChange: (value: string) => void;
  timezone: string;
  onTimezoneChange: (value: string) => void;
  answers: SlotAnswers;
  onAnswersChange: (next: SlotAnswers) => void;
  submitting: boolean;
  error: string | null;
  submitLabel: string;
  onSubmit: (event: React.FormEvent) => void;
}) {
  const { t, locale, format: fmt } = useI18n();
  const yesCount = Object.values(answers).filter((state) => state === "yes").length;
  const maybeCount = Object.values(answers).filter((state) => state === "maybe").length;
  const unansweredCount = displaySlots.filter((slot) => {
    const state = answers[slot.slotKey];
    return state === undefined || state === "unanswered";
  }).length;

  return (
    <>
      <div className="mb-4 sm:mb-8">
        <p className="text-sm font-medium text-emerald-600">{eventTitle}</p>
        <h1 className="mt-1 text-xl font-bold text-slate-900 sm:mt-2 sm:text-3xl dark:text-white">
          {t.share.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 sm:mt-2 sm:text-base dark:text-slate-400">
          {t.share.subtitle}
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6">
        <Card>
          <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="displayName">{t.share.nameLabel}</Label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(event) => onDisplayNameChange(event.target.value)}
                placeholder={t.share.namePlaceholder}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="timezone">{t.share.timezoneLabel}</Label>
              <TimezoneSelect
                id="timezone"
                value={timezone}
                extra={timezone}
                onChange={onTimezoneChange}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-medium">{t.share.legend}:</span>
          <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            {t.share.unanswered} —
          </span>
          <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-white">{t.share.yes}</span>
          <span className="rounded-md bg-amber-400 px-2 py-0.5 text-amber-950">{t.share.maybe}</span>
          <span className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-slate-800 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100">
            {t.share.no}
          </span>
          <span className="ml-auto text-slate-500">
            {t.share.organizerTime}: {organizerTimezone}
          </span>
        </div>

        <AvailabilityGrid
          displaySlots={displaySlots}
          answers={answers}
          locale={locale}
          labels={{
            yes: t.share.yes,
            maybe: t.share.maybe,
            no: t.share.no,
            unanswered: t.share.unanswered,
          }}
          onChange={onAnswersChange}
        />

        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:sticky sm:bottom-4 sm:z-30 sm:bg-white/95 sm:p-4 sm:shadow-lg sm:backdrop-blur dark:border-slate-700 dark:bg-slate-950 sm:dark:bg-slate-950/95">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-center text-sm text-slate-600 sm:text-left dark:text-slate-300">
              {fmt(t.share.selectedCount, { count: countAnsweredSlots(answers) })}
              {" · "}
              {fmt(t.share.selectedSummary, {
                yes: yesCount,
                maybe: maybeCount,
                unanswered: unansweredCount,
              })}
            </p>
            <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
              {submitting ? t.share.submitting : submitLabel}
            </Button>
          </div>
          {error ? (
            <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>
          ) : null}
        </div>
      </form>
    </>
  );
}
