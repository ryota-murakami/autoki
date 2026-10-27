"use client";

import Link from "next/link";
import { CtaLink } from "@/components/cta-link";
import type { Locale } from "@/lib/i18n/messages";
import { getMessages } from "@/lib/i18n/messages";
import {
  alternativeIndexPath,
  blogIndexPath,
  homePath,
  meetingPlannerPath,
  occasionIndexPath,
  occasionPath,
  timeDiffIndexPath,
  timeDiffPairPath,
} from "@/lib/i18n/paths";
import { OCCASIONS } from "@/lib/occasions/meta";

/**
 * City pairs that used to sit in the landing body.
 *
 * The full catalog stays on the time-difference index. These six are the
 * ones the old homepage linked directly, kept here so that crawl path
 * does not depend on an extra hop.
 */
const POPULAR_TIME_DIFFS = [
  { slug: "tokyo-new-york", ja: "東京 × ニューヨーク", en: "Tokyo × New York" },
  { slug: "tokyo-london", ja: "東京 × ロンドン", en: "Tokyo × London" },
  { slug: "tokyo-singapore", ja: "東京 × シンガポール", en: "Tokyo × Singapore" },
  { slug: "tokyo-sydney", ja: "東京 × シドニー", en: "Tokyo × Sydney" },
  { slug: "tokyo-seoul", ja: "東京 × ソウル", en: "Tokyo × Seoul" },
  { slug: "london-new-york", ja: "ロンドン × ニューヨーク", en: "London × New York" },
] as const;

/**
 * Quiet links under the landing page and the blog.
 *
 * Use-case and city-pair lists live here, grouped, instead of in the
 * landing body. Each group still links to its index, and the indexes
 * stay in the sitemap. {@link HomePage} and the blog views render this.
 *
 * @param locale - Which labels and paths to use.
 * @example
 * ```tsx
 * <SiteFooter locale="ja" />
 * ```
 */
export function SiteFooter({ locale }: { locale: Locale }) {
  const t = getMessages(locale);
  const linkClass = "hover:text-emerald-700 dark:hover:text-emerald-300";

  return (
    <footer className="border-t border-slate-200 py-8 text-sm text-slate-500 dark:border-slate-800">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:grid-cols-2 sm:px-6">
        <nav aria-label={t.landing.useCasesTitle}>
          <p className="font-medium text-slate-700 dark:text-slate-200">{t.landing.useCasesTitle}</p>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {OCCASIONS.map((occasion) => {
              const side = occasion[locale];
              if (!side) return null;
              return (
                <li key={occasion.id}>
                  <Link href={occasionPath(side.slug, locale)} className={linkClass}>
                    {side.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href={occasionIndexPath(locale)} className={`mt-2 inline-flex font-medium text-emerald-700 ${linkClass}`}>
            {t.landing.useCasesAll}
          </Link>
        </nav>
        <nav aria-label={t.landing.timeDiffTitle}>
          <p className="font-medium text-slate-700 dark:text-slate-200">{t.landing.timeDiffTitle}</p>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {POPULAR_TIME_DIFFS.map((item) => (
              <li key={item.slug}>
                <Link href={timeDiffPairPath(item.slug, locale)} className={linkClass}>
                  {item[locale]}
                </Link>
              </li>
            ))}
          </ul>
          <Link href={timeDiffIndexPath(locale)} className={`mt-2 inline-flex font-medium text-emerald-700 ${linkClass}`}>
            {t.landing.timeDiffAll}
          </Link>
        </nav>
      </div>
      <p className="mx-auto mt-6 flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4">
        <CtaLink href={`${homePath(locale)}#how-it-works`} placement="how_it_works" className={linkClass}>
          {t.landing.ctaSecondary}
        </CtaLink>
        <span aria-hidden="true">·</span>
        <Link href={alternativeIndexPath(locale)} className={linkClass}>
          {t.landing.footerCompare}
        </Link>
        <span aria-hidden="true">·</span>
        <Link href={meetingPlannerPath(locale)} className={linkClass}>
          {t.landing.footerPlanner}
        </Link>
        <span aria-hidden="true">·</span>
        <Link href={blogIndexPath(locale)} className={linkClass}>
          {t.landing.footerBlog}
        </Link>
      </p>
      <p className="mt-2 text-center">{t.landing.footer}</p>
    </footer>
  );
}
