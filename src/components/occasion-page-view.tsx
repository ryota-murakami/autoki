import { InternalLink as Link } from "@/components/internal-link";
import { notFound } from "next/navigation";
import { CopyTextButton } from "@/components/copy-text-button";
import { KeepPhrases } from "@/components/keep-phrases";
import { Button } from "@/components/ui/button";
import { comparisonsForOccasion } from "@/lib/alternatives/meta";
import type { Locale } from "@/lib/i18n/messages";
import {
  absoluteUrl,
  alternativePath,
  createTemplatePath,
  homePath,
  occasionIndexPath,
  occasionPath,
} from "@/lib/i18n/paths";
import { occasionCopy, occasionFrameLabels } from "@/lib/occasions/copy";
import {
  dosokaiCreateLabel,
  dosokaiSeasonParagraphs,
  dosokaiSectionHeading,
  withDosokaiSeason,
} from "@/lib/occasions/dosokai-season";
import { getOccasion, getOccasionBySlug } from "@/lib/occasions/meta";
import {
  shinnenkaiCreateLabel,
  shinnenkaiSeasonParagraphs,
  withShinnenkaiSeason,
} from "@/lib/occasions/shinnenkai-season";
import { EN_SITE_NAME, KO_SITE_NAME, SITE_NAME, getSiteUrl } from "@/lib/site";

/**
 * One use-case article plus FAQ JSON-LD.
 *
 * `/tsukaikata/[slug]`, `/en/use-cases/[slug]`, and `/ko/use-cases/[slug]`
 * render this. The primary button opens the create form with this occasion's
 * template. Unknown slugs 404.
 *
 * @param slug - Locale-specific slug.
 * @param locale - Page language.
 * @param now - Clock for the 新年会 year and the 同窓会 年末年始. Other guides ignore it.
 * @example
 * ```tsx
 * <OccasionPageView slug="bonenkai" locale="ja" />
 * ```
 */
export function OccasionPageView({
  slug,
  locale,
  now,
}: {
  slug: string;
  locale: Locale;
  now?: Date;
}) {
  const labels = occasionFrameLabels(locale);
  const occasion = getOccasionBySlug(slug, locale);
  const baseCopy = occasion ? occasionCopy(occasion.id, locale) : null;
  if (!occasion || !baseCopy) notFound();

  // Korean 신년회 shares the id and keeps its own copy.
  const seasonal =
    occasion.id === "shinnenkai" && locale === "ja"
      ? withShinnenkaiSeason(baseCopy, now ?? new Date())
      : null;
  // English and Korean reunion pages keep the Saturday-afternoon copy.
  const dosokai =
    occasion.id === "reunion" && locale === "ja"
      ? withDosokaiSeason(baseCopy, now ?? new Date())
      : null;
  const copy = seasonal?.copy ?? dosokai?.copy ?? baseCopy;
  const season = seasonal?.season ?? null;
  const dosokaiSeason = dosokai?.season ?? null;
  // Home chips stay on `reunion`. This guide's buttons use the seasonal alias.
  const createTemplateId = dosokai ? "dosokai" : occasion.id;

  const site = getSiteUrl();
  const url = absoluteUrl(site, occasionPath(slug, locale));
  const comparisons = comparisonsForOccasion(occasion.id, locale);
  const related = occasion.related.flatMap((id) => {
    const other = getOccasion(id);
    const side = other?.[locale];
    if (!other || !side) return [];
    return [{ id: other.id, slug: side.slug, label: side.label, blurb: side.blurb }];
  });
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        url,
        name: copy.htmlTitle,
        description: copy.description,
        inLanguage: locale,
        isPartOf: {
          "@type": "WebSite",
          name: locale === "ja" ? SITE_NAME : locale === "ko" ? KO_SITE_NAME : EN_SITE_NAME,
          url: absoluteUrl(site, homePath(locale)),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: labels.home,
            item: absoluteUrl(site, homePath(locale)),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: labels.guides,
            item: absoluteUrl(site, occasionIndexPath(locale)),
          },
          { "@type": "ListItem", position: 3, name: copy.h1, item: url },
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
      <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <nav className="text-sm text-slate-500 dark:text-slate-400">
          <Link href={homePath(locale)} className="hover:text-emerald-700 dark:hover:text-emerald-300">
            {labels.home}
          </Link>
          <span aria-hidden="true"> / </span>
          <Link href={occasionIndexPath(locale)} className="hover:text-emerald-700 dark:hover:text-emerald-300">
            {labels.guides}
          </Link>
          <span aria-hidden="true"> / </span>
          <span className="text-slate-700 dark:text-slate-300">{copy.h1}</span>
        </nav>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {copy.h1}
        </h1>
        <p className="mt-4 leading-7 text-slate-700 dark:text-slate-300">
          <KeepPhrases text={copy.lead} />
        </p>
        <div className="mt-6">
          <Link href={createTemplatePath(locale, createTemplateId)}>
            <Button size="lg" className="w-full sm:w-auto">
              {copy.cta}
            </Button>
          </Link>
        </div>
        {season ? (
          <section className="mt-10">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              {season.year}年の新年会はいつ？
            </h2>
            {shinnenkaiSeasonParagraphs(season).map((paragraph) => (
              <p key={paragraph} className="mt-3 leading-7 text-slate-700 dark:text-slate-300">
                <KeepPhrases text={paragraph} />
              </p>
            ))}
            <div className="mt-6">
              <Link href={createTemplatePath(locale, createTemplateId)}>
                <Button size="lg" className="w-full sm:w-auto">
                  {shinnenkaiCreateLabel(season, copy.cta)}
                </Button>
              </Link>
            </div>
          </section>
        ) : null}
        {dosokaiSeason ? (
          <section className="mt-10">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              {dosokaiSectionHeading()}
            </h2>
            {dosokaiSeasonParagraphs(dosokaiSeason).map((paragraph) => (
              <p key={paragraph} className="mt-3 leading-7 text-slate-700 dark:text-slate-300">
                <KeepPhrases text={paragraph} />
              </p>
            ))}
            <div className="mt-6">
              <Link href={createTemplatePath(locale, createTemplateId)}>
                <Button size="lg" className="w-full sm:w-auto">
                  {dosokaiCreateLabel(dosokaiSeason, copy.cta)}
                </Button>
              </Link>
            </div>
          </section>
        ) : null}
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.pickHeading}</h2>
          <p className="mt-3 leading-7 text-slate-700 dark:text-slate-300">
            <KeepPhrases text={copy.pick} />
          </p>
        </section>
        <section className="mt-8">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {copy.deadlineHeading}
          </h2>
          <p className="mt-3 leading-7 text-slate-700 dark:text-slate-300">
            <KeepPhrases text={copy.deadline} />
          </p>
        </section>
        <section className="mt-8">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {copy.sampleHeading}
          </h2>
          <pre className="mt-3 whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-50 p-4 font-sans text-sm leading-6 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <KeepPhrases text={copy.sample} />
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
                <dd className="mt-1 leading-7 text-slate-700 dark:text-slate-300">
                  <KeepPhrases text={faq.answer} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
        {comparisons.length > 0 ? (
          <section className="mt-10">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              {comparisonHeading(locale)}
            </h2>
            <ul className="mt-4 space-y-3">
              {comparisons.map((tool) => (
                <li key={tool.id}>
                  <Link
                    href={alternativePath(tool.slug, locale)}
                    className="font-medium text-emerald-800 hover:underline dark:text-emerald-300"
                  >
                    {tool.label}
                  </Link>
                  <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">{tool.blurb}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {related.length > 0 ? (
          <section className="mt-10">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              {copy.relatedHeading}
            </h2>
            <ul className="mt-4 space-y-3">
              {related.map((item) => (
                <li key={item.id}>
                  <Link
                    href={occasionPath(item.slug, locale)}
                    className="font-medium text-emerald-800 hover:underline dark:text-emerald-300"
                  >
                    {item.label}
                  </Link>
                  <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">{item.blurb}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </article>
    </>
  );
}

/**
 * Heading above the comparison links on a use-case page.
 *
 * Korean guides do not link to comparison articles, so the Korean string
 * is not rendered. It stays so a future Korean comparison list has a label.
 *
 * @param locale - Page language.
 * @returns The heading in that language.
 */
function comparisonHeading(locale: Locale): string {
  if (locale === "en") return "Compare with other tools";
  /* v8 ignore next */
  if (locale === "ko") return "다른 도구와 비교";
  return "ほかのツールと比べる";
}
