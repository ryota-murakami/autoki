"use client";

import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/provider";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";

/**
 * Sticky site chrome: brand mark + word, locale toggle, create CTA.
 *
 * Rendered from {@link RootLayout} on every page. Compact controls at 375px
 * so the logo and buttons stay on one row; full labels from `sm` up.
 * Locale and the create CTA stay `gap-3` apart at every width.
 *
 * @example
 * ```tsx
 * <SiteHeader />
 * ```
 */
export function SiteHeader() {
  const { t } = useI18n();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2 no-underline"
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
          <span className="flex min-w-0 flex-col justify-center leading-none">
            <span className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-xl dark:text-white">
              {t.appName}
            </span>
            <span className="mt-0.5 hidden text-[11px] font-medium text-emerald-600 sm:block">
              {t.appTagline}
            </span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-3">
          <Link
            href="/jisa"
            className="text-sm font-medium text-slate-600 hover:text-emerald-700 dark:text-slate-300"
          >
            {t.nav.timeDiff}
          </Link>
          <LanguageSwitcher />
          <Link href="/create" className="inline-flex">
            <Button size="sm" className="h-9 px-3 sm:h-11 sm:px-5">
              <span className="sm:hidden">{t.nav.createShort}</span>
              <span className="hidden sm:inline">{t.nav.create}</span>
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}
