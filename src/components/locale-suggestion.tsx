"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { switchLocaleHref } from "@/lib/i18n/paths";
import { useI18n } from "@/lib/i18n/provider";

const DISMISS_KEY = "autoki-en-suggest-dismissed";
const LEGACY_LOCALE_KEY = "autoki-locale";

/**
 * Dismissible hint when an English-preferring browser is on a Japanese URL.
 *
 * It never redirects. Crawlers do not run this effect, so both languages
 * stay at the URLs they were fetched from. A stored `autoki-locale=en`
 * from the old in-page toggle also qualifies, so those readers can find `/en`.
 *
 * @example
 * ```tsx
 * <LocaleSuggestion />
 * ```
 */
export function LocaleSuggestion() {
  const { locale } = useI18n();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (locale !== "ja") return;
    try {
      if (window.localStorage.getItem(DISMISS_KEY) === "1") return;
      const languages = window.navigator.languages?.length
        ? window.navigator.languages
        : [window.navigator.language];
      const browserWantsEnglish = languages.some((language) =>
        language.toLowerCase().startsWith("en"),
      );
      const storedEnglish = window.localStorage.getItem(LEGACY_LOCALE_KEY) === "en";
      // Browser language and the old locale flag exist only on the client.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- show the hint after mount so SSR stays banner-free
      if (browserWantsEnglish || storedEnglish) setOpen(true);
    } catch {
      // Storage can throw in private mode; the page still works without the hint.
    }
  }, [locale, pathname]);

  if (!open) return null;

  const href = switchLocaleHref(pathname, searchParams.toString(), "en");

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Dismiss still hides the banner for this view.
    }
    setOpen(false);
  };

  return (
    <div className="border-b border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-50">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-sm leading-6">
          This page is in Japanese. An English version of Autoki is available.
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={href}
            hrefLang="en"
            className="inline-flex h-9 items-center rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-700"
          >
            View in English
          </Link>
          <button
            type="button"
            onClick={dismiss}
            className="inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-emerald-900 hover:bg-emerald-100 dark:text-emerald-100 dark:hover:bg-emerald-900"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
