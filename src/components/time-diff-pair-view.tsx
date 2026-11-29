import { notFound } from "next/navigation";
import { TimeDiffArticle } from "@/components/time-diff-article";
import type { Locale } from "@/lib/i18n/messages";
import { absoluteUrl, homePath, timeDiffIndexPath, timeDiffPairPath } from "@/lib/i18n/paths";
import { pairCopy } from "@/lib/time-diff/copy";
import { computePairFacts, timeDiffInstant } from "@/lib/time-diff/compute";
import { getPair, relatedPairs } from "@/lib/time-diff/pairs";
import { EN_SITE_NAME, SITE_NAME, getSiteUrl } from "@/lib/site";

/**
 * One city-pair article plus JSON-LD, in a single language.
 *
 * Called by `/jisa/[slug]` and `/en/time-difference/[slug]`. Unknown slugs
 * 404. FAQ and breadcrumb structured data use that locale's copy.
 *
 * @param slug - Catalog slug.
 * @param locale - Page locale.
 * @example
 * ```tsx
 * <TimeDiffPairView slug="tokyo-new-york" locale="en" />
 * ```
 */
export function TimeDiffPairView({ slug, locale }: { slug: string; locale: Locale }) {
  const pair = getPair(slug);
  if (!pair) notFound();

  const facts = computePairFacts(pair, timeDiffInstant());
  const copy = pairCopy(facts, locale);
  const related = relatedPairs(pair, 6);
  const site = getSiteUrl();
  const url = absoluteUrl(site, timeDiffPairPath(slug, locale));
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: copy.htmlTitle,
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
      <TimeDiffArticle copy={copy} facts={facts} related={related} locale={locale === "en" ? "en" : "ja"} />
    </>
  );
}
