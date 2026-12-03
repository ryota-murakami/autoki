"use client";

import { useLayoutEffect, useRef } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { AvailabilityGrid } from "@/components/availability-grid";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { summarizeAnswerGrid, type SlotAnswers } from "@/lib/availability";
import { timezoneOptionLabel, type DisplaySlot } from "@/lib/slots";
import { cn } from "@/lib/utils";

/**
 * Slide the slot grid out from under the sticky send bar.
 *
 * The bar is already on screen, so `scrollIntoView` leaves the cells covered.
 * A failed send calls this after the bar has its final height.
 *
 * @param grid - The `[data-answer-grid]` element, or null before it mounts.
 */
function revealAnswerGrid(grid: HTMLElement | null) {
  if (!grid) return;
  const bar = grid.ownerDocument.querySelector("[data-answer-submit-bar]");
  if (!(bar instanceof HTMLElement)) return;
  const gridRect = grid.getBoundingClientRect();
  const barRect = bar.getBoundingClientRect();
  const header = 64;
  const covered = gridRect.bottom - barRect.top;
  // Already clear of the header and the bar.
  if (covered <= 1 && gridRect.top >= header) return;
  const room = barRect.top - header;
  // A tall grid cannot sit fully above the bar. Show its top instead.
  const shift = gridRect.height > room ? gridRect.top - header : gridRect.bottom - (barRect.top - 8);
  if (Math.abs(shift) <= 1) return;
  window.scrollBy(0, shift);
}

/**
 * The invitee answer form: timezone, the yes / maybe / no grid, and a name.
 *
 * The name sits in the sticky send bar. People mark cells and then press the
 * green button; a name left at the top of the page was the usual miss.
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
  allowMaybe = true,
  durationMinutes,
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
  /** False hides たぶん from the legend, the counts, and the tap cycle. */
  allowMaybe?: boolean;
  /** Slot length shown on each cell, such as `10:00–12:00`. */
  durationMinutes?: number;
  onSubmit: (event: React.FormEvent) => void;
}) {
  const { t, locale, format: fmt } = useI18n();
  const nameRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const tally = summarizeAnswerGrid(
    displaySlots.map((slot) => slot.slotKey),
    answers,
  );
  const nameMissing = error === t.share.errors.nameRequired;
  const slotsMissing = error === t.share.errors.slotsRequired;

  // A server rejection can set the error without another click.
  useLayoutEffect(() => {
    if (!nameMissing && !slotsMissing) return;
    if (nameMissing) nameRef.current?.focus();
    revealAnswerGrid(gridRef.current);
  }, [nameMissing, slotsMissing]);

  const submit = (event: React.FormEvent) => {
    // Still inside the click. iOS will not move focus from the effect alone.
    if (!displayName.trim()) nameRef.current?.focus();
    onSubmit(event);
  };

  return (
    <>
      <div className="mb-4 sm:mb-8">
        <p className="text-sm font-medium text-emerald-600">{eventTitle}</p>
        <h1 className="mt-1 text-xl font-bold text-slate-900 sm:mt-2 sm:text-3xl dark:text-white">
          {t.share.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 sm:mt-2 sm:text-base dark:text-slate-400">
          {allowMaybe ? t.share.subtitle : t.share.subtitleNoMaybe}
        </p>
      </div>

      {/* Native required blocked onSubmit, so a missing name never showed our error. */}
      <form onSubmit={submit} noValidate className="space-y-6 pb-64 sm:pb-40">
        <Card>
          <CardContent className="p-4 pt-6 sm:max-w-sm sm:p-6 sm:pt-6">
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
          {allowMaybe ? (
            <span className="rounded-md bg-amber-400 px-2 py-0.5 text-amber-950">{t.share.maybe}</span>
          ) : null}
          <span className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-slate-800 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100">
            {t.share.no}
          </span>
          <span className="ml-auto text-slate-500">
            {t.share.organizerTime}: {timezoneOptionLabel(organizerTimezone, locale)}
          </span>
        </div>

        <div
          ref={gridRef}
          data-answer-grid=""
          data-slots-missing={slotsMissing ? "" : undefined}
          className={cn("scroll-mt-24 rounded-2xl", slotsMissing && "ring-2 ring-red-400 ring-offset-2")}
        >
          {/* Phones used to hide this. A desktop submit with a name and no tap was the other miss. */}
          {displaySlots.length > 0 && (tally.answered === 0 || slotsMissing) ? (
            <p
              data-answer-grid-hint=""
              className={cn(
                "mb-2 text-sm leading-5",
                slotsMissing
                  ? "font-medium text-red-600 dark:text-red-400"
                  : "text-slate-600 dark:text-slate-300",
              )}
            >
              {t.share.gridHint}
            </p>
          ) : null}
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
            scrollHint={t.results.scrollHint}
            allowMaybe={allowMaybe}
            durationMinutes={durationMinutes}
            onChange={onAnswersChange}
          />
        </div>

        {/* Sticky at every width. Phones used to leave this bar under the grid, so a chosen slot had no send button on screen. */}
        <div
          data-answer-submit-bar=""
          className="sticky bottom-2 z-30 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:bottom-4 sm:p-4 dark:border-slate-700 dark:bg-slate-950/95"
        >
          <div className="flex flex-col gap-3">
            <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-sm text-slate-600 sm:justify-start sm:text-left dark:text-slate-300">
              {tally.answered === 0 ? (
                t.share.idleHint
              ) : (
                <>
                  <span className="whitespace-nowrap">
                    {fmt(t.share.selectedCount, { count: tally.answered })}
                  </span>
                  <span className="whitespace-nowrap">
                    {t.share.yes} {tally.yes}
                  </span>
                  {allowMaybe ? (
                    <span className="whitespace-nowrap">
                      {t.share.maybe} {tally.maybe}
                    </span>
                  ) : null}
                  <span className="whitespace-nowrap">
                    {t.share.no} {tally.no}
                  </span>
                  <span className="whitespace-nowrap">
                    {t.share.unanswered} {tally.unanswered}
                  </span>
                </>
              )}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1 space-y-1">
                <Label htmlFor="displayName">{t.share.nameLabel}</Label>
                <Input
                  ref={nameRef}
                  id="displayName"
                  value={displayName}
                  onChange={(event) => onDisplayNameChange(event.target.value)}
                  placeholder={t.share.namePlaceholder}
                  autoComplete="nickname"
                  aria-invalid={nameMissing}
                  aria-describedby={error ? "answer-form-error" : undefined}
                  className={cn(
                    "scroll-mt-24",
                    nameMissing && "border-red-500 focus-visible:ring-red-500",
                  )}
                />
              </div>
              <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
                {submitting ? t.share.submitting : submitLabel}
              </Button>
            </div>
          </div>
          {error ? (
            <p id="answer-form-error" role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          ) : null}
        </div>
      </form>
    </>
  );
}
