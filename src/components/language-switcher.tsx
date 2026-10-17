"use client";

import { Globe2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import type { Locale } from "@/lib/i18n/messages";

/**
 * Toggle between Japanese and English UI.
 *
 * Compact `JA` / `EN` chips on narrow viewports so the header stays one row;
 * full labels plus globe from `sm` up. `gap-2` keeps the globe off the
 * active locale chip; the chips themselves stay one segmented group.
 *
 * @example
 * ```tsx
 * <LanguageSwitcher />
 * ```
 */
export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();

  return (
    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-0.5 sm:rounded-xl sm:p-1 dark:border-slate-700 dark:bg-slate-950">
      <Globe2
        className="ml-1.5 hidden h-4 w-4 shrink-0 text-slate-500 sm:block"
        aria-hidden
      />
      {/* JA/EN stay flush as one segmented control; gap applies only vs the globe. */}
      <div className="flex items-center">
        {(["ja", "en"] as Locale[]).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setLocale(code)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors sm:rounded-lg sm:px-3 sm:py-1.5 sm:text-xs ${
              locale === code
                ? "bg-emerald-600 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
            aria-pressed={locale === code}
            aria-label={code === "ja" ? t.common.ja : t.common.en}
          >
            <span className="sm:hidden">{code === "ja" ? "JA" : "EN"}</span>
            <span className="hidden sm:inline">
              {code === "ja" ? t.common.ja : t.common.en}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
