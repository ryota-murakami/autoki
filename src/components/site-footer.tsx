"use client";

import Link from "next/link";
import type { Locale } from "@/lib/i18n/messages";
import { getMessages } from "@/lib/i18n/messages";
import {
  alternativeIndexPath,
  blogIndexPath,
  meetingPlannerPath,
  occasionIndexPath,
  timeDiffIndexPath,
} from "@/lib/i18n/paths";

/**
 * Quiet links under the landing page and the blog.
 *
 * The header stays the create button and the time-difference link. The blog
 * lives here so the top of the home page does not grow another item.
 * {@link HomePage} and the blog views render this.
 *
 * @param locale - Which labels and paths to use.
 * @example
 * ```tsx
 * <SiteFooter locale="ja" />
 * ```
 */
export function SiteFooter({ locale }: { locale: Locale }) {
  const t = getMessages(locale);

  return (
    <footer className="border-t border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-slate-800">
      <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <Link href={occasionIndexPath(locale)} className="hover:text-emerald-700">
          {t.landing.footerUseCases}
        </Link>
        <span aria-hidden="true">·</span>
        <Link href={alternativeIndexPath(locale)} className="hover:text-emerald-700">
          {t.landing.footerCompare}
        </Link>
        <span aria-hidden="true">·</span>
        <Link href={timeDiffIndexPath(locale)} className="hover:text-emerald-700">
          {t.landing.footerTimeDiff}
        </Link>
        <span aria-hidden="true">·</span>
        <Link href={meetingPlannerPath(locale)} className="hover:text-emerald-700">
          {t.landing.footerPlanner}
        </Link>
        <span aria-hidden="true">·</span>
        <Link href={blogIndexPath(locale)} className="hover:text-emerald-700">
          {t.landing.footerBlog}
        </Link>
      </p>
      <p className="mt-2">{t.landing.footer}</p>
    </footer>
  );
}
