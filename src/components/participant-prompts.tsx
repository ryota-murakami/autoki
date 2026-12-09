"use client";

import { InternalLink as Link } from "@/components/internal-link";
import { TemplateQuickStart } from "@/components/template-quick-start";
import type { ReactNode } from "react";
import { trackClientEvent } from "@/lib/analytics-client";
import { useI18n } from "@/lib/i18n/provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { templateQuickStart } from "@/lib/template-chips";
import { cn } from "@/lib/utils";
import {
  ANSWER_DONE_CREATE_PLACEMENT,
  ANSWER_DONE_TEMPLATE_PLACEMENT,
  answerDoneCreateHref,
  eventIdFromEventPath,
  footerHref,
  participantCtaHref,
} from "@/lib/share-links";

/** Which create prompt the saved-answer screen should show. */
export type SavedAnswerCreatePrompt = "after_submit" | "legacy_pill";

/**
 * Pick the one create prompt for a saved answer.
 *
 * {@link SharePageClient} calls this for the confirmation screen.
 * A fresh submit or update gets {@link ParticipantAfterSubmitCard} inside
 * the confirmation. Reopening a stored answer keeps {@link ParticipantCreateCta}
 * under the results. The two never render together.
 *
 * @param justSaved - True only after this session's submit or update succeeded.
 * @returns `after_submit` for that moment, otherwise the older pill.
 * @example
 * ```ts
 * savedAnswerCreatePrompt(true);
 * ```
 */
export function savedAnswerCreatePrompt(justSaved: boolean): SavedAnswerCreatePrompt {
  // The success moment is the card. A later visit is the older pill, never both.
  if (justSaved) return "after_submit";
  return "legacy_pill";
}

/**
 * Where the create prompt sits once a time is confirmed.
 *
 * {@link SharePageClient} calls this for both the answer form and the
 * saved-answer screen. A confirmed visit leads with the decided time.
 * The older pill goes directly under that card, except at the moment of
 * a fresh save, which already shows {@link ParticipantAfterSubmitCard}.
 * The saved screen then hides its own copy of the pill.
 *
 * @param confirmed - The organizer has set one slot.
 * @param justSaved - This session just stored an answer. False on a reopen and on the form.
 * @returns Whether to render {@link ParticipantCreateCta} under the schedule, and whether the saved screen should skip its pill.
 * @example
 * ```ts
 * confirmedParticipantLead({ confirmed: true, justSaved: false });
 * ```
 */
export function confirmedParticipantLead(input: {
  confirmed: boolean;
  justSaved: boolean;
}): { showReturnCta: boolean; hideSavedReturnCta: boolean } {
  if (!input.confirmed) {
    return { showReturnCta: false, hideSavedReturnCta: false };
  }
  // The success card already asks them to host. A second pill would stack two asks.
  if (input.justSaved) {
    return { showReturnCta: false, hideSavedReturnCta: true };
  }
  return { showReturnCta: true, hideSavedReturnCta: true };
}

/**
 * Create link shown the moment an answer is saved.
 *
 * {@link ParticipantSavedScreen} renders this directly under the thank-you
 * card, above the person's own result, the best times, and calendar actions.
 * A 390×844 phone sees the line, the seasonal chips, and the button without
 * scrolling. It is not a dialog and it does not replace the thank-you.
 * Chip clicks are `cta_click` with placement {@link ANSWER_DONE_TEMPLATE_PLACEMENT}
 * and `template` set to the occasion id. The button stays
 * {@link ANSWER_DONE_CREATE_PLACEMENT}. Its href uses `utm_medium=answer_done`
 * and keeps the page locale. Chip hrefs use `?template=` on that same locale.
 * {@link InternalLink} carries `internal`. The older `participant_cta` pill
 * is a different visit and is not rendered here.
 *
 * @param eventPath - Locale event path, such as `/e/abc` or `/en/e/abc`.
 * @param now - Instant that orders the chips. The page passes `new Date()`.
 * @example
 * ```tsx
 * <ParticipantAfterSubmitCard eventPath="/e/abc" now={new Date("2026-12-15T03:00:00.000Z")} />
 * ```
 */
export function ParticipantAfterSubmitCard({
  eventPath,
  now,
}: {
  eventPath: string;
  now: Date;
}) {
  const { t, locale } = useI18n();
  const eventId = eventIdFromEventPath(eventPath);
  const href = answerDoneCreateHref(locale, eventId);
  const chips = templateQuickStart(locale, now);

  return (
    <section
      data-answer-done-create=""
      className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-950"
    >
      <p className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-50">
        {t.growth.afterSubmit.title}
      </p>
      <div className="mt-3">
        <TemplateQuickStart
          chips={chips}
          placement={ANSWER_DONE_TEMPLATE_PLACEMENT}
          locale={locale}
          title={t.landing.quickStart}
          eventId={eventId}
          align="start"
        />
      </div>
      <Link
        href={href}
        data-cta-placement={ANSWER_DONE_CREATE_PLACEMENT}
        data-event-path={eventPath}
        onClick={() => {
          trackClientEvent("cta_click", {
            placement: ANSWER_DONE_CREATE_PLACEMENT,
            path: eventPath,
            // Lets a [test] event drop out of the human cta total.
            ...(eventId ? { eventId } : {}),
          });
        }}
        className={cn(
          buttonVariants({ variant: "outline" }),
          "mt-3 h-auto min-h-11 w-full whitespace-normal border-slate-300 px-4 py-2 text-center text-sm font-medium leading-snug text-slate-700 hover:bg-slate-50 dark:text-slate-200",
        )}
      >
        {t.growth.afterSubmit.cta}
      </Link>
    </section>
  );
}

/**
 * Confirmation after an invitee stores an answer.
 *
 * {@link SharePageClient} renders this instead of the answer form.
 * On a fresh save the thank-you stays first. The create link sits under that
 * card and above the person's own result, the best times, and the calendar,
 * so a phone sees it without scrolling. {@link savedAnswerCreatePrompt} puts
 * that link here. A reopened answer keeps the choice in the card and the
 * older pill under the results.
 *
 * @param justSaved - True when this session just submitted or updated.
 * @param eventTitle - Name of the gathering they answered.
 * @param displayName - Name shown on a later visit, in place of the thank-you line.
 * @param eventPath - Locale path recorded on the after-submit click.
 * @param now - Instant for the seasonal chips. Ignored when this visit only reopened an answer.
 * @param onEdit - Opens the answer form again.
 * @param hideReturnCta - Skip the pill when the confirmed card already showed it.
 * @param leading - Own attendance. Under the create link on a fresh save, inside the card on a reopen.
 * @param children - Best times and other results, under the create link on a fresh save.
 * @example
 * ```tsx
 * <ParticipantSavedScreen justSaved eventTitle="定例" displayName="田中" eventPath="/e/abc" now={new Date("2026-12-15T03:00:00.000Z")} onEdit={() => undefined} />
 * ```
 */
export function ParticipantSavedScreen({
  justSaved,
  eventTitle,
  displayName,
  eventPath,
  now,
  onEdit,
  hideReturnCta = false,
  leading,
  children,
}: {
  justSaved: boolean;
  eventTitle: string;
  displayName: string;
  eventPath: string;
  now: Date;
  onEdit: () => void;
  /** True when the confirmed-time card already rendered {@link ParticipantCreateCta}. */
  hideReturnCta?: boolean;
  /** Own choice, such as 参加 on a fixed attendance event. */
  leading?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const prompt = savedAnswerCreatePrompt(justSaved);
  // Only this success moment lifts the result. A later visit keeps it in the card.
  const createBeforeResults = prompt === "after_submit";

  return (
    <>
      <Card>
        <CardHeader>
          <p className="text-sm font-medium text-emerald-600">{eventTitle}</p>
          <CardTitle>{justSaved ? t.share.success.title : t.share.alreadyAnswered}</CardTitle>
          <CardDescription>
            {justSaved ? t.share.success.description : displayName}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* A reopen still shows the choice here. A fresh save moves it below the link. */}
          {createBeforeResults ? null : leading}
          <Button variant="outline" onClick={onEdit} className="w-full">
            {t.share.alreadyAnsweredCta}
          </Button>
        </CardContent>
      </Card>
      {/* Fresh save: under the thank-you, above own result, best times, and calendar. */}
      {createBeforeResults ? (
        <div className="mt-4">
          <ParticipantAfterSubmitCard eventPath={eventPath} now={now} />
        </div>
      ) : null}
      {/* Attendance calendar lives in this block. Keeping it below leaves the link on screen. */}
      {createBeforeResults && leading ? <div className="mt-4">{leading}</div> : null}
      {children}
      {/* A confirmed reopen already placed this pill under the decided time. */}
      {prompt === "legacy_pill" && !hideReturnCta ? (
        <ParticipantCreateCta eventPath={eventPath} />
      ) : null}
    </>
  );
}

/**
 * Quiet prompt for someone who already answered and came back.
 *
 * {@link ParticipantSavedScreen} shows it under the results, only when
 * this visit did not just save. The fresh-save card replaces it at the
 * moment of success so the two asks do not stack. The organizer results
 * page does not use it, because that viewer already has an event.
 * The click is a `cta_click` with placement `participant_cta`, and the href
 * carries the same medium so the next page view shows up in the utm breakdown.
 * `from` is the event they answered, taken from `eventPath`.
 *
 * @param eventPath - Locale event path, such as `/e/abc` or `/en/e/abc`.
 * @example
 * ```tsx
 * <ParticipantCreateCta eventPath="/e/abc" />
 * ```
 */
export function ParticipantCreateCta({
  eventPath,
  className,
}: {
  eventPath: string;
  /** Replaces the default top margin when the pill sits under the confirmed card. */
  className?: string;
}) {
  const { t, locale } = useI18n();
  const href = participantCtaHref(locale, eventIdFromEventPath(eventPath));

  return (
    <p className={cn("text-center", className ?? "mt-6")}>
      <Link
        href={href}
        data-cta-placement="participant_cta"
        onClick={() => {
          trackClientEvent("cta_click", { placement: "participant_cta" });
        }}
        className="inline-block max-w-full rounded-full border border-emerald-200 bg-white px-4 py-2 text-center text-sm font-medium leading-snug text-emerald-800 shadow-sm hover:bg-emerald-50 dark:border-emerald-900 dark:bg-slate-950 dark:text-emerald-200 dark:hover:bg-emerald-950/40"
      >
        {t.growth.participantCta}
      </Link>
    </p>
  );
}

/**
 * Small brand link at the bottom of an invitee page.
 *
 * {@link SharePageClient} renders this on every state of `/e/[id]`, including
 * before the answer is sent. It stays a text link so the answer form stays
 * the page. Clicks are `cta_click` with placement `footer`.
 *
 * @example
 * ```tsx
 * <ParticipantFooter />
 * ```
 */
export function ParticipantFooter() {
  const { t, locale } = useI18n();
  const href = footerHref(locale);

  return (
    <footer className="mt-8 text-center">
      <Link
        href={href}
        onClick={() => {
          trackClientEvent("cta_click", { placement: "footer" });
        }}
        className="text-xs text-slate-400 underline-offset-2 hover:text-emerald-700 hover:underline dark:text-slate-500 dark:hover:text-emerald-300"
      >
        {t.growth.footerBrand}
      </Link>
    </footer>
  );
}
