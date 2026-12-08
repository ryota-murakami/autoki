"use client";

import { useEffect, useState } from "react";
import { InternalLink as Link } from "@/components/internal-link";
import { usePathname, useSearchParams } from "next/navigation";
import { languageSwitchMetadata } from "@/lib/analytics-shared";
import { trackClientEvent } from "@/lib/analytics-client";
import { browserPrefersKorean, browserPrefersNonJapanese } from "@/lib/i18n/locale-preference";
import {
  englishSuggestionHref,
  koreanSuggestionHref,
  publicPathname,
  showsEnglishSuggestion,
} from "@/lib/i18n/paths";
import { useI18n } from "@/lib/i18n/provider";

const DISMISS_KEY = "autoki-en-suggest-dismissed";
const KO_DISMISS_KEY = "autoki-ko-suggest-dismissed";
const LEGACY_LOCALE_KEY = "autoki-locale";

/**
 * One-line hint when a non-Japanese browser is on a Japanese URL.
 *
 * It never redirects. Crawlers that do not run this effect stay on the URL
 * they fetched, so hreflang is unchanged. Close is remembered in
 * localStorage. A stored `autoki-locale=en` from the old in-page toggle
 * also qualifies, so those readers can still find `/en`.
 * {@link showsEnglishSuggestion} hides it on create and event pages.
 *
 * @param englishBlogSlugs - Diary slugs that exist in English. A missing one links to `/en`.
 * @example
 * ```tsx
 * <LocaleSuggestion englishBlogSlugs={["2026-10-22-hello"]} />
 * ```
 */
export function LocaleSuggestion({
  englishBlogSlugs,
}: {
  englishBlogSlugs: readonly string[];
}) {
  const { locale } = useI18n();
  const pathname = publicPathname(usePathname());
  const searchParams = useSearchParams();
  const [kind, setKind] = useState<"en" | "ko" | null>(null);

  useEffect(() => {
    if (locale !== "ja") return;
    // Create and /e/* are working screens. The banner stays on marketing pages.
    if (!showsEnglishSuggestion(pathname)) return;
    try {
      const languages = window.navigator.languages?.length
        ? window.navigator.languages
        : [window.navigator.language];
      // Korean readers get the Korean hint, not the English one.
      if (browserPrefersKorean(languages)) {
        if (window.localStorage.getItem(KO_DISMISS_KEY) === "1") return;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- show the hint after mount so SSR stays banner-free
        setKind("ko");
        return;
      }
      if (window.localStorage.getItem(DISMISS_KEY) === "1") return;
      const storedEnglish = window.localStorage.getItem(LEGACY_LOCALE_KEY) === "en";
      // Browser language exists only on the client. SSR stays banner-free.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- show the hint after mount so SSR stays banner-free
      if (browserPrefersNonJapanese(languages) || storedEnglish) setKind("en");
    } catch {
      // Storage can throw in private mode; the page still works without the hint.
    }
  }, [locale, pathname]);

  if (!kind || locale !== "ja" || !showsEnglishSuggestion(pathname)) return null;

  const korean = kind === "ko";
  const href = korean
    ? koreanSuggestionHref(pathname, searchParams.toString())
    : englishSuggestionHref(pathname, searchParams.toString(), { englishBlogSlugs });

  const dismiss = () => {
    try {
      window.localStorage.setItem(korean ? KO_DISMISS_KEY : DISMISS_KEY, "1");
    } catch {
      // Dismiss still hides the banner for this view.
    }
    setKind(null);
  };

  return (
    <div
      data-testid={korean ? "korean-version-banner" : "english-version-banner"}
      role="region"
      aria-label={korean ? "한국어 버전" : "English version"}
      className="border-b border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-50"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-1 sm:px-6">
        <Link
          href={href}
          hrefLang={korean ? "ko" : "en"}
          onClick={() => {
            // The banner is a link. It does not write NEXT_LOCALE and it does not redirect on its own.
            trackClientEvent(
              "language_switch",
              languageSwitchMetadata(locale, korean ? "ko" : "en", pathname),
            );
          }}
          className="min-w-0 flex-1 text-xs font-medium leading-5 text-emerald-900 underline decoration-emerald-400 underline-offset-2 hover:text-emerald-700 sm:text-sm dark:text-emerald-100 dark:hover:text-white"
        >
          {korean ? "한국어로 보기" : "English version available"} <span aria-hidden="true">→</span>
        </Link>
        <button
          type="button"
          onClick={dismiss}
          className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-emerald-900 hover:bg-emerald-100 dark:text-emerald-100 dark:hover:bg-emerald-900"
        >
          {korean ? "닫기" : "Close"}
        </button>
      </div>
    </div>
  );
}
