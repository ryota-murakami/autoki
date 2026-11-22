"use client";

import { InternalLink as Link } from "@/components/internal-link";
import type { ReactNode } from "react";
import { trackClientEvent } from "@/lib/analytics-client";
import { useI18n } from "@/lib/i18n/provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  PARTICIPANT_AFTER_SUBMIT_PLACEMENT,
  eventIdFromEventPath,
  footerHref,
  participantAfterSubmitHref,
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
 * Invitation in the confirmation, the moment an answer is saved.
 *
 * {@link ParticipantSavedScreen} renders this above the edit button and
 * above the results list. It is not a dialog. The click is a `cta_click`
 * with placement {@link PARTICIPANT_AFTER_SUBMIT_PLACEMENT} and the event
 * path, separate from the older `participant_cta` pill.
 *
 * @param eventPath - Locale event path, such as `/e/abc` or `/en/e/abc`.
 * @example
 * ```tsx
 * <ParticipantAfterSubmitCard eventPath="/e/abc" />
 * ```
 */
export function ParticipantAfterSubmitCard({ eventPath }: { eventPath: string }) {
  const { t, locale } = useI18n();
  const href = participantAfterSubmitHref(locale, eventIdFromEventPath(eventPath));

  return (
    <section
      data-participant-after-submit=""
      className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-900 dark:bg-emerald-950/40"
    >
      <h2 className="text-base font-bold leading-snug text-slate-900 dark:text-slate-50">
        {t.growth.afterSubmit.title}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
        {t.growth.afterSubmit.body}
      </p>
      <Link
        href={href}
        data-cta-placement={PARTICIPANT_AFTER_SUBMIT_PLACEMENT}
        data-event-path={eventPath}
        onClick={() => {
          trackClientEvent("cta_click", {
            placement: PARTICIPANT_AFTER_SUBMIT_PLACEMENT,
            path: eventPath,
          });
        }}
        className={cn(
          buttonVariants({ variant: "outline", size: "lg" }),
          "mt-3 h-auto min-h-12 w-full whitespace-normal px-4 py-3 text-center text-balance leading-snug",
        )}
      >
        {t.growth.afterSubmit.cta}
      </Link>
      <p className="mt-2 text-center text-xs leading-5 text-emerald-800/80 dark:text-emerald-200/80">
        {t.growth.afterSubmit.checklist}
      </p>
    </section>
  );
}

/**
 * Confirmation after an invitee stores an answer.
 *
 * {@link SharePageClient} renders this instead of the answer form.
 * On a fresh save the person's own result stays first. The host card is one
 * outline action under the results. {@link savedAnswerCreatePrompt} puts that
 * card here, and the older pill under `children` when the page is only reopened.
 *
 * @param justSaved - True when this session just submitted or updated.
 * @param eventTitle - Name of the gathering they answered.
 * @param displayName - Name shown on a later visit, in place of the thank-you line.
 * @param eventPath - Locale path recorded on the after-submit click.
 * @param onEdit - Opens the answer form again.
 * @param hideReturnCta - Skip the pill when the confirmed card already showed it.
 * @param leading - Own attendance, shown inside the confirmation before edit.
 * @param children - Results that stay above the host card.
 * @example
 * ```tsx
 * <ParticipantSavedScreen justSaved eventTitle="定例" displayName="田中" eventPath="/e/abc" onEdit={() => undefined} />
 * ```
 */
export function ParticipantSavedScreen({
  justSaved,
  eventTitle,
  displayName,
  eventPath,
  onEdit,
  hideReturnCta = false,
  leading,
  children,
}: {
  justSaved: boolean;
  eventTitle: string;
  displayName: string;
  eventPath: string;
  onEdit: () => void;
  /** True when the confirmed-time card already rendered {@link ParticipantCreateCta}. */
  hideReturnCta?: boolean;
  /** Own choice, such as 参加 on a fixed attendance event. */
  leading?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const prompt = savedAnswerCreatePrompt(justSaved);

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
          {leading}
          <Button variant="outline" onClick={onEdit} className="w-full">
            {t.share.alreadyAnsweredCta}
          </Button>
        </CardContent>
      </Card>
      {children}
      {/* Fresh save: one outline create action under the person's own result. */}
      {prompt === "after_submit" ? (
        <div className="mt-6">
          <ParticipantAfterSubmitCard eventPath={eventPath} />
        </div>
      ) : null}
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
