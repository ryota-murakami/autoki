"use client";

import { InternalLink as Link } from "@/components/internal-link";
import { buttonVariants } from "@/components/ui/button";
import { trackClientEvent } from "@/lib/analytics-client";
import { useI18n } from "@/lib/i18n/provider";
import { eventPath } from "@/lib/i18n/paths";
import { ORGANIZER_COPY_PLACEMENT, organizerCopyHref } from "@/lib/share-links";
import { cn } from "@/lib/utils";

/**
 * Quiet control that starts a new event from the one the organizer already has.
 *
 * {@link CreatedPageClient} shows it under the share actions.
 * {@link ResultsPageClient} shows it at the bottom of the organizer results.
 * {@link CreateEventForm} shows it under the edit form. The click is a
 * `cta_click` with placement {@link ORGANIZER_COPY_PLACEMENT}. The href is
 * {@link organizerCopyHref}, so the next page view carries
 * `utm_medium=organizer_copy` and `from` is only the public id.
 *
 * @param eventId - Public event id. The organizer secret is not a prop.
 * @param className - Extra layout classes. Width stays full unless overridden.
 * @param quiet - Text link. The created page uses this. Results keeps the outline button.
 * @example
 * ```tsx
 * <OrganizerCopyLink eventId="abc" />
 * ```
 */
export function OrganizerCopyLink({
  eventId,
  className,
  quiet = false,
}: {
  eventId: string;
  className?: string;
  /** Underlined text link, same weight as “設定を直す” on the created page. */
  quiet?: boolean;
}) {
  const { t, locale } = useI18n();
  const href = organizerCopyHref(locale, eventId);
  const path = eventPath(eventId, locale);

  return (
    <Link
      href={href}
      data-cta-placement={ORGANIZER_COPY_PLACEMENT}
      data-event-path={path}
      onClick={() => {
        trackClientEvent("cta_click", {
          placement: ORGANIZER_COPY_PLACEMENT,
          path,
        });
      }}
      className={cn(
        quiet
          ? buttonVariants({ variant: "quiet", size: "inline" })
          : buttonVariants({ variant: "outline" }),
        quiet
          ? "w-auto text-left"
          : "h-auto min-h-12 w-full whitespace-normal border-slate-200 px-4 py-3 text-center text-sm font-medium leading-snug text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-slate-100",
        className,
      )}
    >
      {t.growth.organizerCopy}
    </Link>
  );
}
