"use client";

import { Suspense } from "react";
import { InternalLink as Link } from "@/components/internal-link";
import { usePathname, useSearchParams } from "next/navigation";
import { Globe2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { languageSwitchMetadata } from "@/lib/analytics-shared";
import { trackClientEvent } from "@/lib/analytics-client";
import { rememberLocaleCookie } from "@/lib/i18n/locale-decision";
import { publicPathname, switchLocaleHref, type BlogSwitchPost } from "@/lib/i18n/paths";
import type { Locale } from "@/lib/i18n/messages";

/**
 * Link between the Japanese, English, and Korean URL of the current page.
 *
 * Navigation, not client state: `/`, `/en`, and `/ko` are real documents.
 * The query string is kept so an organizer `?key=` survives the switch.
 * A diary post, a city pair, or a guide with no Korean article opens `/ko`.
 *
 * @param blogPosts - Diary slugs and dates. A missing translation opens the index.
 * @example
 * ```tsx
 * <LanguageSwitcher blogPosts={[]} />
 * ```
 */
export function LanguageSwitcher({ blogPosts }: { blogPosts: readonly BlogSwitchPost[] }) {
  return (
    <Suspense fallback={<SwitcherChrome search="" blogPosts={blogPosts} />}>
      <SwitcherWithSearch blogPosts={blogPosts} />
    </Suspense>
  );
}

function SwitcherWithSearch({ blogPosts }: { blogPosts: readonly BlogSwitchPost[] }) {
  const searchParams = useSearchParams();
  return <SwitcherChrome search={searchParams.toString()} blogPosts={blogPosts} />;
}

function SwitcherChrome({
  search,
  blogPosts,
}: {
  search: string;
  blogPosts: readonly BlogSwitchPost[];
}) {
  const { locale, t } = useI18n();
  const pathname = publicPathname(usePathname());

  return (
    <nav
      aria-label={t.common.language}
      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-0.5 sm:rounded-xl sm:p-1 dark:border-slate-700 dark:bg-slate-950"
    >
      <Globe2
        className="ml-1.5 hidden h-4 w-4 shrink-0 text-slate-500 sm:block"
        aria-hidden
      />
      <div className="flex items-center">
        {(["ja", "en", "ko"] as Locale[]).map((code) => {
          const active = locale === code;
          const label = code === "ja" ? t.common.ja : code === "ko" ? t.common.ko : t.common.en;
          const short = code === "ja" ? "JA" : code === "ko" ? "KO" : "EN";
          return (
            <Link
              key={code}
              href={switchLocaleHref(pathname, search, code, { blogPosts })}
              hrefLang={code}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                // The proxy reads this on the next outside open of `/` or an event URL.
                // This click's href is already that language, so the hop does not undo it.
                document.cookie = rememberLocaleCookie(code);
                // A beacon, not a redirect. Arrival at `/` does not emit this event.
                trackClientEvent("language_switch", languageSwitchMetadata(locale, code, pathname));
              }}
              className={`rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors sm:rounded-lg sm:px-2.5 sm:py-1.5 sm:text-xs ${
                active
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
