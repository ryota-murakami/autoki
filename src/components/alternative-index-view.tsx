import { InternalLink as Link } from "@/components/internal-link";
import { Button } from "@/components/ui/button";
import { alternativeIndexCopy } from "@/lib/alternatives/copy";
import { getAlternative } from "@/lib/alternatives/meta";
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
 * Index of comparison articles in one language.
 *
 * `/hikaku`, `/en/alternatives`, and `/ko/alternatives` render this. The table is a summary;
 * each named tool links to the article that cites its sources.
 *
 * @param locale - Which names and links to print.
 * @example
 * ```tsx
 * <AlternativeIndexView locale="ja" />
 * ```
 */
export function AlternativeIndexView({ locale }: { locale: Locale }) {
  const copy = alternativeIndexCopy(locale);
  const site = getSiteUrl();
  const indexPath = alternativeIndexPath(locale);
  const homeLabel = locale === "en" ? "Home" : locale === "ko" ? "홈" : "ホーム";
  const meetingSlug = locale === "en" ? "team-meeting" : locale === "ko" ? "dongari" : "meeting";
  const meetingLabel =
    locale === "en" ? "Team meeting" : locale === "ko" ? "동아리·스터디" : "打ち合わせ・会議";
  const guidesLabel =
    locale === "en" ? "All scheduling guides" : locale === "ko" ? "모든 안내 보기" : "場面ごとの使い方";
  const linkedRows = copy.rows.flatMap((row) => {
    if (row.id === "autoki") {
      return [{ ...row, href: createPath(locale) }];
    }
    const item = getAlternative(row.id);
    const side = item?.[locale];
    // Index rows only list tools that have a page in this language.
    /* v8 ignore next */
    if (!side) return [];
    return [{ ...row, href: alternativePath(side.slug, locale) }];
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
          numberOfItems: linkedRows.length,
          itemListElement: linkedRows.map((row, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: row.name,
            url: absoluteUrl(site, row.href),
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
            {homeLabel}
          </Link>
          <span aria-hidden="true"> / </span>
          <span className="text-slate-700 dark:text-slate-300">{copy.h1}</span>
        </nav>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {copy.h1}
        </h1>
        <p className="mt-4 leading-7 text-slate-700 dark:text-slate-300">{copy.lead}</p>
        <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600 dark:bg-slate-900 dark:text-slate-400">
          {copy.asOf}
        </p>

        <section className="mt-8">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.tableHeading}</h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                  <th scope="col" className="px-3 py-3 font-medium text-slate-500 dark:text-slate-400">
                    {copy.columns.tool}
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium text-slate-500 dark:text-slate-400">
                    {copy.columns.create}
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium text-slate-500 dark:text-slate-400">
                    {copy.columns.price}
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium text-slate-500 dark:text-slate-400">
                    {copy.columns.answer}
                  </th>
                </tr>
              </thead>
              <tbody>
                {linkedRows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-slate-200 align-top last:border-b-0 dark:border-slate-800"
                  >
                    <th scope="row" className="px-3 py-3 font-semibold">
                      <Link
                        href={row.href}
                        className="text-emerald-800 hover:underline dark:text-emerald-300"
                      >
                        {row.name}
                      </Link>
                    </th>
                    <td className="px-3 py-3 leading-6 text-slate-700 dark:text-slate-300">
                      {row.create}
                    </td>
                    <td className="px-3 py-3 leading-6 text-slate-700 dark:text-slate-300">
                      {row.price}
                    </td>
                    <td className="px-3 py-3 leading-6 text-slate-700 dark:text-slate-300">
                      {row.answer}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <ul className="mt-8 divide-y divide-slate-200 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {linkedRows
            .filter((row) => row.id !== "autoki")
            .map((row) => {
              const item = getAlternative(row.id);
              const blurb = item?.[locale]?.blurb;
              return (
                <li key={row.id}>
                  <Link
                    href={row.href}
                    className="block px-4 py-4 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">{row.name}</span>
                    <span className="mt-1 block text-sm leading-6 text-slate-600 dark:text-slate-400">
                      {blurb}
                    </span>
                  </Link>
                </li>
              );
            })}
        </ul>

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
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.guidesHeading}</h2>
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
      </div>
    </>
  );
}
