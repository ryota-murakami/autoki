"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { trackClientEvent } from "@/lib/analytics-client";
import { useI18n } from "@/lib/i18n/provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  PARTICIPANT_AFTER_SUBMIT_PLACEMENT,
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
 * Small invitation in the confirmation, right after an answer is saved.
 *
 * {@link ParticipantSavedScreen} renders this under the edit button and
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
  const href = participantAfterSubmitHref(locale);

  return (
    <section
      data-participant-after-submit=""
      className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-900 dark:bg-emerald-950/40"
    >
      <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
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
        className={cn(buttonVariants({ size: "sm" }), "mt-3 w-full sm:w-auto")}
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
 * Editing the answer stays the first action. {@link savedAnswerCreatePrompt}
 * puts the host card in this card on a fresh save, and the older pill
 * under `children` (the results) when the page is only reopened.
 *
 * @param justSaved - True when this session just submitted or updated.
 * @param eventTitle - Name of the gathering they answered.
 * @param displayName - Name shown on a later visit, in place of the thank-you line.
 * @param eventPath - Locale path recorded on the after-submit click.
 * @param onEdit - Opens the answer form again.
 * @param children - Results that stay above the older pill.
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
  children,
}: {
  justSaved: boolean;
  eventTitle: string;
  displayName: string;
  eventPath: string;
  onEdit: () => void;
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
          <Button variant="outline" onClick={onEdit} className="w-full">
            {t.share.alreadyAnsweredCta}
          </Button>
          {/* Fresh save only. Reopening an answer uses the pill under the results. */}
          {prompt === "after_submit" ? (
            <ParticipantAfterSubmitCard eventPath={eventPath} />
          ) : null}
        </CardContent>
      </Card>
      {children}
      {prompt === "legacy_pill" ? <ParticipantCreateCta /> : null}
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
 *
 * @example
 * ```tsx
 * <ParticipantCreateCta />
 * ```
 */
export function ParticipantCreateCta() {
  const { t, locale } = useI18n();
  const href = participantCtaHref(locale);

  return (
    <p className="mt-6 text-center">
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
