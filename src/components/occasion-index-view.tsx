import { InternalLink as Link } from "@/components/internal-link";
import { CopyTextButton } from "@/components/copy-text-button";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/messages";
import {
  absoluteUrl,
  alternativeIndexPath,
  createPath,
  homePath,
  occasionIndexPath,
  occasionPath,
  withEnglishMark,
} from "@/lib/i18n/paths";
import { occasionFrameLabels, occasionIndexCopy } from "@/lib/occasions/copy";
import { getOccasion } from "@/lib/occasions/meta";
import { orderedOccasionIds } from "@/lib/template-chips";
import { EN_SITE_NAME, KO_SITE_NAME, SITE_NAME, getSiteUrl } from "@/lib/site";

/**
 * Index of scheduling occasions in one language.
 *
 * `/tsukaikata`, `/en/use-cases`, and `/ko/use-cases` render this. Each card
 * links to the article, which is where the prefilled create button lives.
 *
 * @param locale - Which names and links to print.
 * @example
 * ```tsx
 * <OccasionIndexView locale="ja" />
 * ```
 */
export function OccasionIndexView({ locale }: { locale: Locale }) {
  const copy = occasionIndexCopy(locale);
  const labels = occasionFrameLabels(locale);
  const site = getSiteUrl();
  const indexPath = occasionIndexPath(locale);
  const pages = orderedOccasionIds(locale, new Date()).flatMap((id) => {
    const occasion = getOccasion(id);
    const side = occasion?.[locale];
    // orderedOccasionIds already skipped a language with no page.
    /* v8 ignore next */
    if (!side) return [];
    return [{ id, ...side }];
  });
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: copy.h1,
        description: copy.description,
        url: absoluteUrl(site, indexPath),
        inLanguage: locale,
        isPartOf: {
          "@type": "WebSite",
          name: locale === "ja" ? SITE_NAME : locale === "ko" ? KO_SITE_NAME : EN_SITE_NAME,
          url: absoluteUrl(site, homePath(locale)),
        },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: pages.length,
          itemListElement: pages.map((page, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: page.label,
            url: absoluteUrl(site, occasionPath(page.slug, locale)),
          })),
        },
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
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <nav className="text-sm text-slate-500 dark:text-slate-400">
          <Link href={homePath(locale)} className="hover:text-emerald-700 dark:hover:text-emerald-300">
            {labels.home}
          </Link>
          <span aria-hidden="true"> / </span>
          <span className="text-slate-700 dark:text-slate-300">{copy.h1}</span>
        </nav>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {copy.h1}
        </h1>
        <p className="mt-4 leading-7 text-slate-700 dark:text-slate-300">{copy.lead}</p>
        <ul className="mt-8 divide-y divide-slate-200 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {pages.map((page) => (
            <li key={page.id}>
              <Link
                href={occasionPath(page.slug, locale)}
                className="block px-4 py-4 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              >
                <span className="font-semibold text-slate-900 dark:text-white">{page.label}</span>
                <span className="mt-1 block text-sm leading-6 text-slate-600 dark:text-slate-400">
                  {page.blurb}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.pickHeading}</h2>
          <p className="mt-3 leading-7 text-slate-700 dark:text-slate-300">{copy.pick}</p>
        </section>
        <section className="mt-8">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {copy.deadlineHeading}
          </h2>
          <p className="mt-3 leading-7 text-slate-700 dark:text-slate-300">{copy.deadline}</p>
        </section>
        <section className="mt-8">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {copy.sampleHeading}
          </h2>
          <pre className="mt-3 whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-50 p-4 font-sans text-sm leading-6 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            {copy.sample}
          </pre>
          <div className="mt-3">
            <CopyTextButton text={copy.sample} label={copy.copyLabel} copiedLabel={copy.copiedLabel} />
          </div>
        </section>
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.faqHeading}</h2>
          <dl className="mt-4 space-y-6">
            {copy.faqs.map((faq) => (
              <div key={faq.question}>
                <dt className="font-medium text-slate-900 dark:text-white">{faq.question}</dt>
                <dd className="mt-1 leading-7 text-slate-700 dark:text-slate-300">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
        <p className="mt-10 text-sm leading-6">
          <Link
            href={alternativeIndexPath(locale)}
            className="font-medium text-emerald-800 hover:underline dark:text-emerald-300"
          >
            {withEnglishMark(locale, labels.compare)}
          </Link>
        </p>
        <div className="mt-6">
          <Link href={createPath(locale)}>
            <Button size="lg">{copy.cta}</Button>
          </Link>
        </div>
      </div>
    </>
  );
}
