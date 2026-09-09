"use client";

import { Globe2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import type { Locale } from "@/lib/i18n/messages";

/** Toggle between Japanese and English UI. @example <LanguageSwitcher /> */
export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();

  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-950">
      <Globe2 className="ml-2 h-4 w-4 text-slate-500" aria-hidden />
      {(["ja", "en"] as Locale[]).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLocale(code)}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            locale === code
              ? "bg-emerald-600 text-white"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
          aria-pressed={locale === code}
        >
          {code === "ja" ? t.common.ja : t.common.en}
        </button>
      ))}
    </div>
  );
}
