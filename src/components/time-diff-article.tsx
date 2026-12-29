import type { ReactNode } from "react";
import { InternalLink as Link } from "@/components/internal-link";
import { TimeDiffClocks } from "@/components/time-diff-clocks";
import { TimeDiffLocalNow } from "@/components/time-diff-local-now";
import { Button } from "@/components/ui/button";
import { homePath, timeDiffIndexPath, timeDiffPairPath } from "@/lib/i18n/paths";
import { plannerCopy } from "@/lib/meeting-planner/copy";
import { plannerPairHref } from "@/lib/meeting-planner/query";
import { cityNameJa } from "@/lib/time-diff/cities";
import { dayOffsetLabel, type PairCopy } from "@/lib/time-diff/copy";
import { formatClock, type PairFacts } from "@/lib/time-diff/compute";
import { createEventHref, type CityPair } from "@/lib/time-diff/pairs";

/**
 * Keeps the light-theme color name, and shows a dark-theme name for the same rows.
 *
 * Compromise rows are pale yellow in light mode and dark amber in dark mode.
 * {@link TimeDiffArticle} passes the caption, the meeting note, and FAQ
 * answers through this so 「黄色い」 stays on a light screen.
 *
 * @param text - Locale copy that may name those rows.
 * @returns The original string, or both names with one hidden per scheme.
 *
 * @example
 * ```tsx
 * <ThemeToneText text="表の黄色い行が妥協枠です。" />
 * ```
 */
function ThemeToneText({ text }: { text: string }): ReactNode {
  const dark = text
    .replaceAll("黄色い行", "暗い琥珀色の行")
    .replaceAll("黄は", "暗い琥珀色は")
    .replaceAll("Amber rows", "Dark amber rows")
    .replaceAll("Amber is", "Dark amber is");
  // No color name here. One text node keeps the light sentence intact.
  if (dark === text) return text;
  return (
    <>
      <span className="scheme-light-copy">{text}</span>
      <span className="scheme-dark-copy">{dark}</span>
    </>
  );
}

/**
 * One language's time-difference article.
 *
 * One locale per URL. Japanese stays on `/jisa`, English on
 * `/en/time-difference`. The numbers come from {@link PairFacts}.
 *
 * @param copy - Locale strings from {@link pairCopy}.
 * @param facts - Offsets, table, and meeting ranges.
 * @param related - Internal links to neighboring pairs.
 * @param locale - Which city names and day labels to print.
 * @example
 * ```tsx
 * <TimeDiffArticle copy={ja} facts={facts} related={related} locale="ja" />
 * ```
 */
export function TimeDiffArticle({
  copy,
  facts,
  related,
  locale,
}: {
  copy: PairCopy;
  facts: PairFacts;
  related: CityPair[];
  locale: "ja" | "en";
}) {
  const href = createEventHref(facts.pair, locale);

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <nav className="text-sm text-slate-500 dark:text-slate-400" aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href={homePath(locale)} className="hover:text-emerald-700 dark:hover:text-emerald-300">
              {copy.breadcrumbHome}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href={timeDiffIndexPath(locale)} className="hover:text-emerald-700 dark:hover:text-emerald-300">
              {copy.breadcrumbIndex}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="text-slate-700 dark:text-slate-300">{copy.breadcrumbCurrent}</li>
        </ol>
      </nav>

      <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
        {copy.h1}
      </h1>
      <p className="mt-4 text-lg leading-8 text-slate-800 dark:text-slate-100">{copy.answer}</p>
      <div className="mt-6">
        <TimeDiffClocks cityA={facts.pair.a} cityB={facts.pair.b} locale={locale} />
      </div>
      <p className="mt-6 text-base leading-8 text-slate-700 dark:text-slate-300">{copy.lead}</p>

      <section className="mt-10">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.offsetTitle}</h2>
        <p className="mt-3 leading-7 text-slate-700 dark:text-slate-300">{copy.offsetBody}</p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.localNowTitle}</h2>
        <p className="mt-3 leading-7 text-slate-700 dark:text-slate-300">{copy.localNowBody}</p>
        <TimeDiffLocalNow
          cityA={{
            timeZone: facts.pair.a.timeZone,
            label: locale === "ja" ? cityNameJa(facts.pair.a) : facts.pair.a.nameEn,
          }}
          cityB={{
            timeZone: facts.pair.b.timeZone,
            label: locale === "ja" ? cityNameJa(facts.pair.b) : facts.pair.b.nameEn,
          }}
          locale={locale}
          initialIso={facts.at.toISOString()}
        />
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.dstTitle}</h2>
        <p className="mt-3 leading-7 text-slate-700 dark:text-slate-300">{copy.dstBody}</p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.tableTitle}</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400"><ThemeToneText text={copy.tableCaption} /></p>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full min-w-[28rem] border-collapse text-sm">
            <thead className="bg-slate-50 text-left dark:bg-slate-900">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  {copy.colA}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {copy.colB}
                </th>
              </tr>
            </thead>
            <tbody>
              {facts.hours.map((row) => {
                const tone = row.core
                  ? "bg-emerald-50 dark:bg-emerald-950/40"
                  : row.practical
                    ? "bg-amber-50 dark:bg-amber-950/30"
                    : "";
                return (
                  <tr key={row.aMinutes} className={`border-t border-slate-100 dark:border-slate-800 ${tone}`}>
                    <th scope="row" className="px-4 py-2 font-mono font-medium">
                      {formatClock(row.aMinutes)}
                    </th>
                    <td className="px-4 py-2 font-mono">
                      {dayOffsetLabel(row.bDayOffset, locale)}
                      {formatClock(row.bMinutes)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
          <li className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-sm bg-emerald-200 dark:bg-emerald-950/40"
              aria-hidden
            />
            {copy.coreNote}
          </li>
          <li className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-sm bg-amber-200 dark:bg-amber-950/30"
              aria-hidden
            />
            {copy.practicalNote}
          </li>
        </ul>
      </section>

      <section className="mt-10 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900 dark:bg-emerald-950/20">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.meetingTitle}</h2>
        <p className="mt-3 leading-7 text-slate-700 dark:text-slate-200"><ThemeToneText text={copy.meetingBody} /></p>
        <Link href={href} className="mt-5 inline-flex">
          <Button size="lg">{copy.cta}</Button>
        </Link>
        <p className="mt-3">
          <Link
            href={plannerPairHref(locale, facts.pair.a.timeZone, facts.pair.b.timeZone)}
            className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300"
          >
            {plannerCopy(locale).pairLink}
          </Link>
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.faqTitle}</h2>
        <dl className="mt-4 space-y-5">
          {copy.faqs.map((faq) => (
            <div key={faq.question}>
              <dt className="font-medium text-slate-900 dark:text-white">{faq.question}</dt>
              <dd className="mt-1 leading-7 text-slate-700 dark:text-slate-300"><ThemeToneText text={faq.answer} /></dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{copy.relatedTitle}</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {related.map((item) => (
            <li key={item.slug}>
              <Link
                href={timeDiffPairPath(item.slug, locale)}
                className="inline-flex rounded-full border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:border-emerald-400 hover:text-emerald-800 dark:border-slate-700 dark:text-slate-200 dark:hover:text-emerald-300"
              >
                {locale === "en"
                  ? `${item.a.nameEn} × ${item.b.nameEn}`
                  : `${item.a.nameJa} × ${item.b.nameJa}`}
              </Link>
            </li>
          ))}
          <li>
            <Link
              href={timeDiffIndexPath(locale)}
              className="inline-flex rounded-full border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:text-slate-200"
            >
              {copy.breadcrumbIndex}
            </Link>
          </li>
        </ul>
      </section>
    </article>
  );
}
