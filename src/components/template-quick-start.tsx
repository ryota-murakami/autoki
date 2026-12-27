"use client";

import { CtaLink } from "@/components/cta-link";
import type { Locale } from "@/lib/i18n/messages";
import { templateChipHref, type TemplateChip } from "@/lib/template-chips";
import { cn } from "@/lib/utils";

/**
 * Seasonal row of use-case chips that open a prefilled create form.
 *
 * {@link HomePage} places this under the primary create button so that
 * button stays the main action. {@link CreateEventForm} places it at the
 * top of a blank form. {@link ParticipantAfterSubmitCard} places it on the
 * card shown the moment an answer is saved, without the hint line, so the
 * row still fits on a phone. The first chip is the one {@link templateQuickStart}
 * put first for this month. A click records `cta_click` with the placement
 * and the occasion id, then follows the existing `?template=` link.
 *
 * @param chips - Already ordered. The caller passes {@link templateQuickStart}.
 * @param placement - `template_chip_home`, `template_chip_create`, or `answer_done_template`.
 * @param locale - Used only to build the create path.
 * @param title - Short label, such as 用途から始める.
 * @param hint - One line under the label. Omitted on the post-answer card.
 * @param eventId - Public event id for `answer_done_template`. Home omits it.
 * @param search - Current query. Home passes nothing.
 * @param align - Center on the landing hero, start on the form and the post-answer card.
 * @param nowrap - Home hero only. One scrolling row, with the right edge faded so the next chip shows.
 * @example
 * ```tsx
 * <TemplateQuickStart chips={chips} placement="template_chip_home" locale="ja" title="用途から始める" hint="候補日が入った作成画面が開きます。" />
 * ```
 */
export function TemplateQuickStart({
  chips,
  placement,
  locale,
  title,
  hint,
  eventId,
  search = "",
  align = "center",
  nowrap = false,
}: {
  chips: TemplateChip[];
  placement: "template_chip_home" | "template_chip_create" | "answer_done_template";
  locale: Locale;
  title: string;
  /** Omitted on the post-answer card so the chips stay with the thank-you. */
  hint?: string;
  eventId?: string | null;
  search?: string;
  align?: "center" | "start";
  /** One horizontal row. The create form and the post-answer card keep wrapping. */
  nowrap?: boolean;
}) {
  if (chips.length === 0) return null;

  return (
    <section
      aria-label={title}
      data-template-quick-start={placement}
      className={align === "center" ? "text-center" : "text-left"}
    >
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</p>
      {/* The post-answer card skips this line. Home and the create form keep it. */}
      {hint ? (
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{hint}</p>
      ) : null}
      <ul
        className={cn(
          "mt-3 flex gap-2",
          // Home is one row. The fade shows that another chip is past the edge.
          nowrap
            ? "-mx-4 flex-nowrap overflow-x-auto px-4 [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
            : cn("flex-wrap", align === "center" ? "justify-center" : "justify-start"),
        )}
      >
        {chips.map((chip, index) => {
          // Home and the post-answer card tint this month's first chip. The blank form does not.
          const tintSeasonalLead =
            index === 0 &&
            (placement === "template_chip_home" || placement === "answer_done_template");
          return (
            <li key={chip.id} className={nowrap ? "shrink-0" : undefined}>
              <CtaLink
                href={templateChipHref(locale, chip.id, search)}
                placement={placement}
                template={chip.id}
                eventId={eventId}
                scroll={placement === "template_chip_create" ? false : undefined}
                className={cn(
                  "inline-flex min-h-11 touch-manipulation items-center rounded-full border px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2",
                  tintSeasonalLead
                    ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-900 hover:border-emerald-400 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100 dark:hover:bg-emerald-900"
                    : "border-slate-200 bg-white font-medium text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950 dark:hover:text-emerald-100",
                )}
              >
                {chip.label}
              </CtaLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
