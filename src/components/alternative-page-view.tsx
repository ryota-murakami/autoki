import { InternalLink as Link } from "@/components/internal-link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { alternativeCopy } from "@/lib/alternatives/copy";
import { ALTERNATIVES, getAlternativeBySlug } from "@/lib/alternatives/meta";
import type { ComparisonFact } from "@/lib/alternatives/types";
import type { Locale } from "@/lib/i18n/messages";
import {
  absoluteUrl,
  alternativeIndexPath,
  alternativePath,
  createPath,
  demoPath,
  homePath,
  occasionIndexPath,
  occasionPath,
} from "@/lib/i18n/paths";
import { EN_SITE_NAME, KO_SITE_NAME, SITE_NAME, getSiteUrl } from "@/lib/site";

/**
 * One comparison article: table, when-to-pick, FAQ JSON-LD, and sources.
 *
 * `/hikaku/[slug]`, `/en/alternatives/[slug]`, and `/ko/alternatives/[slug]` render this. The
 * primary button opens `/create`, `/en/create`, or `/ko/create`. Unknown slugs 404.
 *
 * @param slug - Locale-specific slug.
 * @param locale - Page language.
 * @example
 * ```tsx
 * <AlternativePageView slug="doodle" locale="en" />
 * ```
 */
export function AlternativePageView({ slug, locale }: { slug: string; locale: Locale }) {
  const item = getAlternativeBySlug(slug, locale);
  const copy = item ? alternativeCopy(item.id, locale) : null;
  const side = item?.[locale];
  if (!item || !copy || !side) notFound();

  const site = getSiteUrl();
  const url = absoluteUrl(site, alternativePath(slug, locale));
  const indexLabel = locale === "en" ? "Alternatives" : locale === "ko" ? "비교" : "比較";
  const homeLabel = locale === "en" ? "Home" : locale === "ko" ? "홈" : "ホーム";
  const others = ALTERNATIVES.flatMap((other) => {
    const otherSide = other[locale];
    if (!otherSide || other.id === item.id) return [];
    return [{ id: other.id, ...otherSide }];
  });
  const meetingSlug = locale === "en" ? "team-meeting" : locale === "ko" ? "dongari" : "meeting";
  const meetingLabel =
    locale === "en" ? "Team meeting" : locale === "ko" ? "동아리·스터디" : "打ち合わせ・会議";
  const guidesLabel =
    locale === "en" ? "All scheduling guides" : locale === "ko" ? "모든 안내 보기" : "場面ごとの使い方";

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
            name: homeLabel,
            item: absoluteUrl(site, homePath(locale)),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: indexLabel,
            item: absoluteUrl(site, alternativeIndexPath(locale)),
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
            {homeLabel}
          </Link>
          <span aria-hidden="true"> / </span>
          <Link href={alternativeIndexPath(locale)} className="hover:text-emerald-700 dark:hover:text-emerald-300">
            {indexLabel}
          </Link>
          <span aria-hidden="true"> / </span>
          <span className="text-slate-700 dark:text-slate-300">{side.label}</span>
        </nav>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {copy.h1}
        </h1>
        <p className="mt-4 leading-7 text-slate-700 dark:text-slate-300">{copy.lead}</p>
        <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600 dark:bg-slate-900 dark:text-slate-400">
          {copy.asOf}
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link href={createPath(locale)}>
            <Button size="lg" className="w-full sm:w-auto">
              {copy.cta}
            </Button>
          </Link>
          <Link
            href={demoPath(locale)}
            className="text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
          >
            {copy.demo}
          </Link>
        </div>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {copy.tableHeading}
          </h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                  <th scope="col" className="px-3 py-3 font-medium text-slate-500 dark:text-slate-400">
                    {copy.featureColumn}
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold text-slate-900 dark:text-white">
                    {copy.autokiColumn}
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold text-slate-900 dark:text-white">
                    {side.label}
                  </th>
                </tr>
              </thead>
              <tbody>
                {copy.rows.map((row) => (
                  <tr
                    key={row.feature}
                    className="border-b border-slate-200 align-top last:border-b-0 dark:border-slate-800"
                  >
                    <th
                      scope="row"
                      className="px-3 py-3 font-medium text-slate-900 dark:text-white"
                    >
                      {row.feature}
                    </th>
                    <td className="px-3 py-3 leading-6 text-slate-700 dark:text-slate-300">
                      <FactText fact={row.autoki} />
                    </td>
                    <td className="px-3 py-3 leading-6 text-slate-700 dark:text-slate-300">
                      <FactText fact={row.other} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {copy.pickOtherHeading}
          </h2>
          {copy.pickOther.map((paragraph) => (
            <p key={paragraph} className="mt-3 leading-7 text-slate-700 dark:text-slate-300">
              {paragraph}
            </p>
          ))}
        </section>
        <section className="mt-8">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {copy.pickAutokiHeading}
          </h2>
          {copy.pickAutoki.map((paragraph) => (
            <p key={paragraph} className="mt-3 leading-7 text-slate-700 dark:text-slate-300">
              {paragraph}
            </p>
          ))}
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

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {copy.guidesHeading}
          </h2>
          <ul className="mt-4 space-y-2">
            <li>
              <Link
                href={occasionPath(meetingSlug, locale)}
                className="font-medium text-emerald-800 hover:underline dark:text-emerald-300"
              >
                {meetingLabel}
              </Link>
            </li>
            <li>
              <Link
                href={occasionIndexPath(locale)}
                className="font-medium text-emerald-800 hover:underline dark:text-emerald-300"
              >
                {guidesLabel}
              </Link>
            </li>
          </ul>
        </section>

        {others.length > 0 ? (
          <section className="mt-10">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              {copy.othersHeading}
            </h2>
            <ul className="mt-4 space-y-3">
              {others.map((other) => (
                <li key={other.id}>
                  <Link
                    href={alternativePath(other.slug, locale)}
                    className="font-medium text-emerald-800 hover:underline dark:text-emerald-300"
                  >
                    {other.label}
                  </Link>
                  <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">{other.blurb}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {copy.sourcesHeading}
          </h2>
          <ul className="mt-4 space-y-2 text-sm leading-6">
            {copy.sources.map((source) => (
              <li key={source.href}>
                <a
                  href={source.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-800 underline hover:no-underline dark:text-emerald-300"
                >
                  {source.label}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link href={createPath(locale)}>
            <Button size="lg" className="w-full sm:w-auto">
              {copy.cta}
            </Button>
          </Link>
          <Link
            href={demoPath(locale)}
            className="text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
          >
            {copy.demo}
          </Link>
        </div>
      </article>
    </>
  );
}

/**
 * Fact text plus the public pages it came from.
 *
 * Table cells call this so a citation stays next to the sentence.
 */
function FactText({ fact: cell }: { fact: ComparisonFact }) {
  return (
    <>
      <span>{cell.text}</span>
      {cell.links && cell.links.length > 0 ? (
        <span className="mt-1 block text-xs leading-5">
          {cell.links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="mr-3 text-emerald-800 underline hover:no-underline dark:text-emerald-300"
            >
              {link.label}
            </a>
          ))}
        </span>
      ) : null}
    </>
  );
}
