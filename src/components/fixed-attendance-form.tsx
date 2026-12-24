"use client";

import { useEffect, useRef } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatLocalizedDate } from "@/lib/dates";
import { fixedClockLabel, type FixedBlock } from "@/lib/fixed-attendance";
import type { AnswerState, SlotAnswers } from "@/lib/availability";
import { cn } from "@/lib/utils";

/**
 * Attendance form for an event whose time is already decided.
 *
 * {@link SharePageClient} renders this instead of the slot grid when
 * `dateMode` is `fixed`. Each block is one yes / no / maybe choice.
 *
 * @param blocks - One to three decided times from the event.
 * @param answers - Current marks, keyed by {@link FixedBlock.slotKey}.
 * @example
 * ```tsx
 * <FixedAttendanceForm eventTitle="定例" blocks={blocks} ... />
 * ```
 */
export function FixedAttendanceForm({
  eventTitle,
  blocks,
  organizerTimezone,
  viewerTimezone,
  onViewerTimezoneChange,
  displayName,
  onDisplayNameChange,
  answers,
  onAnswersChange,
  submitting,
  error,
  onSubmit,
}: {
  eventTitle: string;
  blocks: FixedBlock[];
  organizerTimezone: string;
  viewerTimezone: string;
  onViewerTimezoneChange: (zone: string) => void;
  displayName: string;
  onDisplayNameChange: (value: string) => void;
  answers: SlotAnswers;
  onAnswersChange: (next: SlotAnswers) => void;
  submitting: boolean;
  error: string | null;
  onSubmit: (event: React.FormEvent) => void;
}) {
  const { t, locale, format: fmt } = useI18n();
  const copy = t.share.fixed;
  const nameRef = useRef<HTMLInputElement>(null);
  const nameMissing = error === t.share.errors.nameRequired;

  // A server rejection can set the error without another click.
  useEffect(() => {
    if (!nameMissing) return;
    nameRef.current?.focus();
    nameRef.current?.scrollIntoView({ block: "center" });
  }, [nameMissing]);

  const submit = (event: React.FormEvent) => {
    // Still inside the click. iOS will not move focus from the effect alone.
    if (!displayName.trim()) nameRef.current?.focus();
    onSubmit(event);
  };

  const choose = (slotKey: string, state: AnswerState) => {
    onAnswersChange({ ...answers, [slotKey]: state });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div>
        <p className="text-sm font-medium text-emerald-600">{eventTitle}</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{copy.lead}</h1>
      </div>

      {blocks.map((block) => {
        const clocks = fixedClockLabel(block, organizerTimezone, viewerTimezone);
        const selected = answers[block.slotKey];
        return (
          <Card key={block.slotKey}>
            <CardContent className="space-y-4 p-5 sm:p-6">
              <div>
                <p className="text-lg font-semibold text-slate-900 dark:text-white">
                  {formatLocalizedDate(block.date, locale)}
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-300">
                  {clocks.organizerRange}
                </p>
                {clocks.viewerRange ? (
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {fmt(copy.yourTime, { range: clocks.viewerRange })}
                  </p>
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Choice
                  label={copy.yes}
                  pressed={selected === "yes"}
                  onClick={() => choose(block.slotKey, "yes")}
                  className={
                    selected === "yes"
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-200 hover:bg-emerald-50 dark:border-slate-700 dark:hover:bg-emerald-950"
                  }
                />
                <Choice
                  label={copy.no}
                  pressed={selected === "no"}
                  onClick={() => choose(block.slotKey, "no")}
                  className={
                    selected === "no"
                      ? "border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                  }
                />
                <Choice
                  label={copy.maybe}
                  pressed={selected === "maybe"}
                  onClick={() => choose(block.slotKey, "maybe")}
                  className={
                    selected === "maybe"
                      ? "border-amber-400 bg-amber-400 text-amber-950"
                      : "border-slate-200 hover:bg-amber-50 dark:border-slate-700 dark:hover:bg-amber-950/40"
                  }
                />
              </div>
            </CardContent>
          </Card>
        );
      })}

      <div className="space-y-2">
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
          className="scroll-mt-24"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="fixed-timezone">{t.share.timezoneLabel}</Label>
        <TimezoneSelect
          id="fixed-timezone"
          value={viewerTimezone}
          extra={[viewerTimezone, organizerTimezone]}
          onChange={onViewerTimezoneChange}
        />
        <p data-timezone-auto-hint="" className="text-xs text-slate-500 dark:text-slate-400">
          {t.share.timezoneAutoHint}
        </p>
      </div>

      {error ? (
        <p id="answer-form-error" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">
          {error}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? t.share.submitting : copy.submit}
      </Button>
    </form>
  );
}

function Choice({
  label,
  pressed,
  onClick,
  className,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
  className: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "min-h-12 rounded-xl border px-3 text-base font-semibold transition-colors",
        className,
      )}
    >
      {label}
    </button>
  );
}
