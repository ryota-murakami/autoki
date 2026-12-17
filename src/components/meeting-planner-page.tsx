import { InternalLink as Link } from "@/components/internal-link";
import { KeepPhrases } from "@/components/keep-phrases";
import { MeetingPlannerTool } from "@/components/meeting-planner-tool";
import type { Locale } from "@/lib/i18n/messages";
import {
  absoluteUrl,
  carryInternalFlag,
  homePath,
  meetingPlannerPath,
  timeDiffIndexPath,
} from "@/lib/i18n/paths";
import { plannerCopy } from "@/lib/meeting-planner/copy";
import { parsePlannerSearch, searchParamsToString } from "@/lib/meeting-planner/query";
import { EN_SITE_NAME, SITE_NAME, getSiteUrl } from "@/lib/site";

/**
 * Server-rendered planner article: explanation, steps, FAQ, and the tool.
 *
 * `/jisa/keisan` and `/en/meeting-planner` both render this. The prose is in
 * the HTML without waiting on the grid's client effects. FAQPage JSON-LD
 * uses the same questions.
 *
 * @param locale - Page language.
 * @param searchParams - Next.js query promise (`date`, `tz`, and anything to keep).
 * @example
 * ```tsx
 * <MeetingPlannerPage locale="en" searchParams={searchParams} />
 * ```
 */
export async function MeetingPlannerPage({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const current = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") current.set(key, value);
  }
  const state = parsePlannerSearch(searchParamsToString(raw), locale, new Date());
  const copy = plannerCopy(locale);
  const site = getSiteUrl();
  const path = meetingPlannerPath(locale);
  const url = absoluteUrl(site, path);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        url,
        name: copy.h1,
        description: copy.description,
        inLanguage: locale,
        isPartOf: {
          "@type": "WebSite",
          name: locale === "en" ? EN_SITE_NAME : SITE_NAME,
          url: absoluteUrl(site, homePath(locale)),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: copy.breadcrumbHome,
            item: absoluteUrl(site, homePath(locale)),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: copy.breadcrumbIndex,
            item: absoluteUrl(site, timeDiffIndexPath(locale)),
          },
          { "@type": "ListItem", position: 3, name: copy.breadcrumbCurrent, item: url },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: copy.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <article className="mx-auto max-w-3xl overflow-x-clip px-4 py-8 sm:px-6 sm:py-12">
        <nav className="text-sm text-slate-500 dark:text-slate-400" aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link
                href={carryInternalFlag(homePath(locale), current)}
                className="hover:text-emerald-700 dark:hover:text-emerald-300"
              >
                {copy.breadcrumbHome}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link
                href={carryInternalFlag(timeDiffIndexPath(locale), current)}
                className="hover:text-emerald-700 dark:hover:text-emerald-300"
              >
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
        <p className="mt-4 leading-7 text-slate-700 dark:text-slate-300">
          <KeepPhrases text={copy.lead} />
        </p>
        <MeetingPlannerTool locale={locale} initial={state} internal={current.get("internal")} />
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.howTitle}</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 leading-7 text-slate-700 dark:text-slate-300">
            {copy.howSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.explainTitle}</h2>
          <p className="mt-3 leading-7 text-slate-700 dark:text-slate-300">{copy.explainBody}</p>
        </section>
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.faqTitle}</h2>
          <dl className="mt-4 space-y-5">
            {copy.faqs.map((faq) => (
              <div key={faq.question}>
                <dt className="font-medium text-slate-900 dark:text-white">{faq.question}</dt>
                <dd className="mt-1 leading-7 text-slate-700 dark:text-slate-300">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      </article>
    </>
  );
}
