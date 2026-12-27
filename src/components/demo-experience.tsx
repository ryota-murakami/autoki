"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { InternalLink as Link } from "@/components/internal-link";
import { ArrowRight } from "lucide-react";
import { AvailabilityAnswerForm } from "@/components/availability-answer-form";
import { ResultsOverview } from "@/components/results-overview";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { trackClientEvent } from "@/lib/analytics-client";
import { createPageViewDeduper } from "@/lib/analytics-shared";
import {
  countAnsweredSlots,
  markUntouchedAsUnanswered,
  type SlotAnswers,
} from "@/lib/availability";
import { buildDemoFixture, demoCreateHref, demoResults } from "@/lib/demo-event";
import type { Locale } from "@/lib/i18n/messages";
import { useI18n } from "@/lib/i18n/provider";
import { demoPath } from "@/lib/i18n/paths";
import { detectTimezone, getDisplaySlots } from "@/lib/slots";

/**
 * List the sample guests in a sentence.
 *
 * Japanese uses the ideographic comma. English uses "and" before the last name.
 *
 * @param names - Display names from {@link buildDemoFixture}.
 * @param locale - UI language.
 * @returns A single phrase with no trailing punctuation.
 */
function formatGuestNames(names: string[], locale: Locale): string {
  // Japanese lists use 、 and do not insert "and".
  if (locale === "ja") return names.join("、");
  if (locale === "ko") return names.join(", ");
  if (names.length < 2) return names[0] ?? "";
  const last = names[names.length - 1] ?? "";
  if (names.length === 2) return `${names[0]} and ${last}`;
  return `${names.slice(0, -1).join(", ")}, and ${last}`;
}

/** Strict Mode remounts the demo once; a second view in this window is not a new visit. */
const demoViewDeduper = createPageViewDeduper();

/** The browser zone does not change during a visit. */
function subscribeBrowserTimezone() {
  return () => {};
}

/**
 * Zone used for the server render.
 *
 * UTC is replaced after hydration by {@link detectTimezone}, the same way
 * the create form avoids a hydration mismatch.
 */
function serverTimezoneSnapshot() {
  return "UTC";
}

/**
 * Interactive sample of the invitee answer screen and the organizer results.
 *
 * Mounted by the `/demo` and `/en/demo` pages. The visitor's submit stays in
 * React state: {@link buildDemoFixture} never calls the events API, so a
 * curious first visit cannot create a row.
 *
 * @example
 * ```tsx
 * <DemoExperience />
 * ```
 */
export function DemoExperience() {
  const { t, locale, format: fmt } = useI18n();
  const now = useMemo(() => new Date(), []);
  const fixture = useMemo(() => buildDemoFixture(locale, now), [locale, now]);
  const [displayName, setDisplayName] = useState("");
  const detectedZone = useSyncExternalStore(
    subscribeBrowserTimezone,
    detectTimezone,
    serverTimezoneSnapshot,
  );
  const [timezoneOverride, setTimezoneOverride] = useState<string | null>(null);
  const timezone = timezoneOverride ?? detectedZone;
  const [answers, setAnswers] = useState<SlotAnswers>({});
  const [error, setError] = useState<string | null>(null);
  const [submittedName, setSubmittedName] = useState<string | null>(null);

  useEffect(() => {
    const path = demoPath(locale);
    if (!demoViewDeduper.shouldRecord(path)) return;
    trackClientEvent("demo_view", { path });
  }, [locale]);

  const displaySlots = useMemo(
    () => getDisplaySlots(fixture.slotKeys, fixture.organizerTimezone, timezone),
    [fixture, timezone],
  );

  const guestNames = formatGuestNames(
    fixture.participants.map((person) => person.displayName),
    locale,
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!displayName.trim()) {
      setError(t.share.errors.nameRequired);
      return;
    }
    if (countAnsweredSlots(answers) === 0) {
      setError(t.share.errors.slotsRequired);
      return;
    }

    // Local only. A real answer posts to /api/events/:id/availability.
    setSubmittedName(displayName.trim());
    trackClientEvent("demo_complete", { path: demoPath(locale) });
  };

  if (submittedName) {
    const results = demoResults(fixture, {
      displayName: submittedName,
      answers: markUntouchedAsUnanswered(answers, fixture.slotKeys),
    });
    return (
      <div className="mx-auto min-w-0 max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        <DemoNotice lead={t.demo.resultsLead} savedNote={t.demo.savedNote} badge={t.demo.badge} />
        <div className="mb-6">
          <p className="text-sm font-medium text-emerald-600">{fixture.title}</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
            {t.results.title}
          </h1>
          <p className="mt-2 text-slate-600 dark:text-slate-400">{t.results.subtitle}</p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {t.results.responses}:{" "}
            <span className="font-semibold text-slate-900 dark:text-white">
              {results.responses.length}
              {t.results.people}
            </span>
          </p>
        </div>

        <div className="mb-6 max-w-md space-y-2">
          <Label htmlFor="demo-timezone">{t.results.timezoneLabel}</Label>
          <TimezoneSelect
            id="demo-timezone"
            value={timezone}
            extra={fixture.organizerTimezone}
            onChange={setTimezoneOverride}
          />
          <p data-timezone-auto-hint="" className="text-xs text-slate-500 dark:text-slate-400">
            {t.results.timezoneAutoHint}
          </p>
        </div>

        <ResultsOverview
          organizerTimezone={fixture.organizerTimezone}
          displaySlots={displaySlots}
          overlaps={results.overlaps}
          bestSlots={results.bestSlots}
          responses={results.responses}
          timezone={timezone}
          calendar={{
            durationMinutes: fixture.slotDurationMinutes,
          }}
        />

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => setSubmittedName(null)}
          >
            {t.demo.edit}
          </Button>
        </div>

        <DemoCreateCta href={demoCreateHref(locale, now)} label={t.demo.cta} hint={t.demo.ctaHint} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <DemoNotice
        lead={t.demo.lead}
        savedNote={t.demo.savedNote}
        badge={t.demo.badge}
        extra={fmt(t.demo.answeredBy, { names: guestNames })}
        stepsTitle={t.demo.stepsTitle}
        steps={t.demo.steps}
      />
      <AvailabilityAnswerForm
        eventTitle={fixture.title}
        organizerTimezone={fixture.organizerTimezone}
        displaySlots={displaySlots}
        displayName={displayName}
        onDisplayNameChange={setDisplayName}
        timezone={timezone}
        onTimezoneChange={setTimezoneOverride}
        answers={answers}
        onAnswersChange={setAnswers}
        submitting={false}
        error={error}
        submitLabel={t.share.submit}
        durationMinutes={fixture.slotDurationMinutes}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

/**
 * Amber label so the sample cannot be mistaken for a live invite.
 *
 * @param badge - Short "Demo" word.
 * @param lead - What this screen is.
 * @param savedNote - States that nothing is written.
 * @param extra - Optional line, such as who already answered.
 */
function DemoNotice({
  badge,
  lead,
  savedNote,
  extra,
  stepsTitle,
  steps,
}: {
  badge: string;
  lead: string;
  savedNote: string;
  extra?: string;
  stepsTitle?: string;
  steps?: readonly string[];
}) {
  return (
    <section className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-3 sm:mb-6 sm:px-4 dark:border-amber-900 dark:bg-amber-950/40">
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
        {badge}
      </p>
      <p className="mt-1 text-sm font-medium text-amber-950 dark:text-amber-50">
        {lead} {savedNote}
      </p>
      {extra ? (
        <p className="mt-1 text-sm leading-6 text-amber-900/80 dark:text-amber-100/80">{extra}</p>
      ) : null}
      {steps && stepsTitle ? (
        <div className="mt-2">
          <p className="text-xs font-semibold text-amber-900 dark:text-amber-100">{stepsTitle}</p>
          <ol className="mt-1 space-y-0.5">
            {steps.map((step, index) => (
              <li key={step} className="text-sm leading-6 text-amber-900/80 dark:text-amber-100/80">
                {index + 1}. {step}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}

/**
 * Closing link into the real create form, including its template query.
 *
 * @param href - {@link demoCreateHref}.
 * @param label - Button text.
 * @param hint - One line under the button.
 */
function DemoCreateCta({ href, label, hint }: { href: string; label: string; hint: string }) {
  return (
    <Card className="mt-6">
      <CardContent className="flex flex-col gap-3 py-6">
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{hint}</p>
        <Link href={href} className={buttonVariants({ className: "w-full sm:w-auto" })}>
          {label}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </CardContent>
    </Card>
  );
}
