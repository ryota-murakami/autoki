"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/provider";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";

/** Site header with nav and locale toggle. @example <SiteHeader /> */
export function SiteHeader() {
  const { t } = useI18n();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link href="/" className="group flex items-baseline gap-2">
          <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.appName}
          </span>
          <span className="text-xs font-medium text-emerald-600">{t.appTagline}</span>
        </Link>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link href="/create" className="hidden sm:inline-flex">
            <Button>{t.nav.create}</Button>
          </Link>
          <Link href="/create" className="sm:hidden">
            <Button size="sm">{t.nav.create}</Button>
          </Link>
        </div>
      </div>
    </header>
  );
}
