"use client";

import { InternalLink as Link } from "@/components/internal-link";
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
  withEnglishMark,
} from "@/lib/i18n/paths";
import { getOccasion } from "@/lib/occasions/meta";
import { footerOccasionIds } from "@/lib/template-chips";

/**
 * City pairs that used to sit in the landing body.
 *
 * The full catalog stays on the time-difference index. These six are the
 * ones the old homepage linked directly, kept here so that crawl path
 * does not depend on an extra hop.
 */
const POPULAR_TIME_DIFFS = [
  { slug: "tokyo-new-york", ja: "東京 × ニューヨーク", en: "Tokyo × New York", ko: "도쿄 × 뉴욕" },
  { slug: "tokyo-london", ja: "東京 × ロンドン", en: "Tokyo × London", ko: "도쿄 × 런던" },
  { slug: "tokyo-singapore", ja: "東京 × シンガポール", en: "Tokyo × Singapore", ko: "도쿄 × 싱가포르" },
  { slug: "tokyo-sydney", ja: "東京 × シドニー", en: "Tokyo × Sydney", ko: "도쿄 × 시드니" },
  { slug: "tokyo-seoul", ja: "東京 × ソウル", en: "Tokyo × Seoul", ko: "도쿄 × 서울" },
  { slug: "london-new-york", ja: "ロンドン × ニューヨーク", en: "London × New York", ko: "런던 × 뉴욕" },
] as const;

/**
 * Official accounts. Japanese keeps あうとき. English and Korean say Autoki.
 */
const SOCIAL_LINKS = [
  { href: "https://x.com/autoki_app", network: "X", Icon: XMark },
  { href: "https://bsky.app/profile/autoki-app.bsky.social", network: "Bluesky", Icon: BlueskyMark },
] as const;

/**
 * Quiet links under the landing page and the blog.
 *
 * Use-case and city-pair lists live here, grouped, instead of in the
 * landing body. Each group still links to its index, and the indexes
 * stay in the sitemap. X and Bluesky sit on their own centered row, above
 * the copyright, with the same gap as the text links. {@link HomePage} and
 * the blog views render this.
 *
 * @param locale - Which labels and paths to use.
 * @example
 * ```tsx
 * <SiteFooter locale="ja" />
 * ```
 */
export function SiteFooter({ locale, now = new Date() }: { locale: Locale; now?: Date }) {
  const t = getMessages(locale);
  const linkClass = "hover:text-emerald-700 dark:hover:text-emerald-300";
  // City pairs, the planner, and the diary have no Korean pages. Those links stay English.
  const articles: "ja" | "en" = locale === "ja" ? "ja" : "en";
  const pairLabel = (item: (typeof POPULAR_TIME_DIFFS)[number]) =>
    withEnglishMark(locale, locale === "ja" ? item.ja : locale === "ko" ? item.ko : item.en);
  const englishLabel = (label: string) => withEnglishMark(locale, label);
  const brand = locale === "ja" ? "あうとき" : "Autoki";

  return (
    <footer className="border-t border-slate-200 py-8 text-sm text-slate-500 dark:text-slate-400 dark:border-slate-800">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:grid-cols-2 sm:px-6">
        <nav aria-label={t.landing.useCasesTitle}>
          <p className="font-medium text-slate-700 dark:text-slate-200">{t.landing.useCasesTitle}</p>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {footerOccasionIds(locale, now).map((id) => {
              const side = getOccasion(id)?.[locale];
              // orderedOccasionIds already skipped a language with no page.
              /* v8 ignore next */
              if (!side) return null;
              return (
                <li key={id}>
                  <Link href={occasionPath(side.slug, locale)} className={linkClass}>
                    {side.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href={occasionIndexPath(locale)} className={`mt-2 inline-flex font-medium text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 ${linkClass}`}>
            {t.landing.useCasesAll}
          </Link>
        </nav>
        <nav aria-label={t.landing.timeDiffTitle}>
          <p className="font-medium text-slate-700 dark:text-slate-200">{t.landing.timeDiffTitle}</p>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {POPULAR_TIME_DIFFS.map((item) => (
              <li key={item.slug}>
                <Link href={timeDiffPairPath(item.slug, articles)} className={linkClass}>
                  {pairLabel(item)}
                </Link>
              </li>
            ))}
          </ul>
          <Link href={timeDiffIndexPath(articles)} className={`mt-2 inline-flex font-medium text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 ${linkClass}`}>
            {englishLabel(t.landing.timeDiffAll)}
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
        <Link href={meetingPlannerPath(articles)} className={linkClass}>
          {englishLabel(t.landing.footerPlanner)}
        </Link>
        <span aria-hidden="true">·</span>
        <Link href={blogIndexPath(articles)} className={linkClass}>
          {englishLabel(t.landing.footerBlog)}
        </Link>
      </p>
      <ul className="mx-auto mt-4 flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4">
        {/* Same gap and hover color as the text links above. */}
        {SOCIAL_LINKS.map(({ href, network, Icon }) => (
          <li key={href}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer me"
              aria-label={`${brand} on ${network}`}
              className={`inline-flex ${linkClass}`}
            >
              <Icon />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-center">{t.landing.footer}</p>
    </footer>
  );
}

/**
 * X mark drawn inline so the footer does not take an icon dependency.
 *
 * {@link SiteFooter} paints this inside the account anchor. The svg is
 * `aria-hidden` because the anchor carries the accessible name.
 */
function XMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="currentColor">
      <path d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z" />
    </svg>
  );
}

/**
 * Bluesky butterfly drawn inline so the footer does not take an icon dependency.
 *
 * {@link SiteFooter} paints this inside the account anchor. The svg is
 * `aria-hidden` because the anchor carries the accessible name.
 */
function BlueskyMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="currentColor">
      <path d="M5.202 2.857C7.954 4.922 10.913 9.11 12 11.358c1.087-2.247 4.046-6.436 6.798-8.501C20.783 1.366 24 .213 24 3.883c0 .732-.42 6.156-.667 7.037-.856 3.061-3.978 3.842-6.755 3.37 4.854.826 6.089 3.562 3.422 6.299-5.065 5.196-7.28-1.304-7.847-2.97-.104-.305-.152-.448-.153-.327 0-.121-.05.022-.153.327-.568 1.666-2.782 8.166-7.847 2.97-2.667-2.737-1.432-5.473 3.422-6.3-2.777.473-5.899-.308-6.755-3.369C.42 10.04 0 4.615 0 3.883c0-3.67 3.217-2.517 5.202-1.026" />
    </svg>
  );
}
