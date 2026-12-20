"use client";

import Image from "next/image";
import { InternalLink as Link } from "@/components/internal-link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/provider";
import {
  createPath,
  homePath,
  isInviteeAnswerPath,
  isOrganizerResultsPath,
  publicPathname,
  timeDiffIndexPath,
  withEnglishMark,
  type BlogSwitchPost,
} from "@/lib/i18n/paths";
import { LanguageSwitcher } from "@/components/language-switcher";
import { buttonVariants } from "@/components/ui/button";

/**
 * Sticky site chrome: brand, locale links, create CTA.
 *
 * Rendered from {@link SiteFrame} on every page. Compact labels at 375px
 * so the logo and buttons stay on one row.
 *
 * @param blogPosts - Diary slugs and dates for the language toggle.
 * @example
 * ```tsx
 * <SiteHeader blogPosts={[]} />
 * ```
 */
export function SiteHeader({ blogPosts }: { blogPosts: readonly BlogSwitchPost[] }) {
  const { t, locale } = useI18n();
  const pathname = publicPathname(usePathname());
  // The button's only job is to open this page, so it stays off while we are here.
  const onCreatePage = pathname === createPath(locale);
  // Answering and confirming outrank creating. The demo is a sample, so its button stays solid.
  const demoPath = /^\/(?:(?:en|ko)\/)?demo\/?$/.test(pathname);
  const createVariant =
    !demoPath && (isInviteeAnswerPath(pathname) || isOrganizerResultsPath(pathname))
      ? "outline"
      : "default";
  const timeDiffHref = locale === "ja" ? timeDiffIndexPath("ja") : timeDiffIndexPath("en");

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div
        className={
          locale === "en"
            ? "mx-auto flex h-14 max-w-6xl items-center justify-between gap-1 px-2 sm:h-16 sm:gap-4 sm:px-6"
            : "mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6"
        }
      >
        <Link
          href={homePath(locale)}
          className="flex shrink-0 items-center gap-2 no-underline"
          aria-label={t.appName}
        >
          <Image
            src="/autoki-icon.svg"
            alt=""
            width={36}
            height={36}
            className="h-8 w-8 shrink-0 sm:h-9 sm:w-9"
            unoptimized
            priority
          />
          <span className="flex flex-col justify-center leading-none">
            <span className="whitespace-nowrap text-base font-bold tracking-tight text-slate-900 sm:text-xl dark:text-white">
              {t.appName}
            </span>
            <span className="mt-0.5 hidden text-[11px] font-medium text-emerald-600 sm:block">
              {t.appTagline}
            </span>
          </span>
        </Link>
        <div className={locale === "en" ? "flex shrink-0 items-center gap-1.5 sm:gap-3" : "flex shrink-0 items-center gap-3"}>
          <Link
            href={timeDiffHref}
            title={withEnglishMark(locale, t.nav.timeDiff)}
            className="text-sm font-medium whitespace-nowrap text-slate-600 hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-300"
          >
            {locale === "en" ? (
              withEnglishMark(locale, t.nav.timeDiff)
            ) : (
              <>
                <span className="sm:hidden">{t.nav.timeDiffShort}</span>
                <span className="hidden sm:inline">{withEnglishMark(locale, t.nav.timeDiff)}</span>
              </>
            )}
          </Link>
          <LanguageSwitcher blogPosts={blogPosts} />
          {onCreatePage ? null : (
            <Link
              href={createPath(locale)}
              data-header-create={createVariant}
              className={buttonVariants({
                variant: createVariant,
                size: "sm",
                className: locale === "en" ? "h-9 px-2 sm:h-11 sm:px-5" : "h-9 px-3 sm:h-11 sm:px-5",
              })}
            >
              <span className="sm:hidden">{t.nav.createShort}</span>
              <span className="hidden sm:inline">{t.nav.create}</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
