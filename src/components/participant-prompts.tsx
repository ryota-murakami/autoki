"use client";

import Link from "next/link";
import { trackClientEvent } from "@/lib/analytics-client";
import { useI18n } from "@/lib/i18n/provider";
import { footerHref, participantCtaHref } from "@/lib/share-links";

/**
 * Quiet prompt for someone who just took part in a poll to host their own.
 *
 * {@link SharePageClient} shows it after an answer is stored.
 * The organizer results page does not, because that viewer already has an event.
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
