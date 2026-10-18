import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PairLocaleToggle } from "@/components/pair-locale-toggle";
import { TimeDiffArticle } from "@/components/time-diff-article";
import { pairCopy } from "@/lib/time-diff/copy";
import { computePairFacts } from "@/lib/time-diff/compute";
import { getPair, PAIRS, relatedPairs } from "@/lib/time-diff/pairs";
import {
  OG_IMAGE_ALT,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
  getSiteUrl,
} from "@/lib/site";

export const dynamicParams = false;
export const revalidate = 86_400;

/**
 * Prebuild every city-pair URL so the time-difference pages are static.
 *
 * Next calls this at build. Unknown slugs 404 because {@link dynamicParams}
 * is false.
 *
 * @returns One `{ slug }` per catalog pair.
 * @example
 * ```ts
 * generateStaticParams();
 * ```
 */
export function generateStaticParams(): Array<{ slug: string }> {
  return PAIRS.map((pair) => ({ slug: pair.slug }));
}

/**
 * Unique title, description, canonical, and social metadata per pair.
 *
 * @param params - Route slug, promised in Next.js 16.
 * @returns Metadata for `/jisa/[slug]`, or an empty object when the slug is unknown.
 * @example
 * ```ts
 * generateMetadata({ params: Promise.resolve({ slug: "tokyo-new-york" }) });
 * ```
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const pair = getPair(slug);
  if (!pair) return {};

  const facts = computePairFacts(pair, new Date());
  const ja = pairCopy(facts, "ja");
  const path = `/jisa/${slug}`;

  return {
    title: ja.htmlTitle,
    description: ja.description,
    alternates: {
      canonical: path,
      languages: { ja: path, en: path, "x-default": path },
    },
    openGraph: {
      type: "website",
      locale: "ja_JP",
      alternateLocale: ["en_US"],
      url: path,
      title: ja.htmlTitle,
      description: ja.description,
      images: [
        {
          url: OG_IMAGE_PATH,
          width: OG_IMAGE_WIDTH,
          height: OG_IMAGE_HEIGHT,
          alt: OG_IMAGE_ALT,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ja.htmlTitle,
      description: ja.description,
      images: [OG_IMAGE_PATH],
    },
  };
}

/**
 * Statically rendered time-difference page for one city pair.
 *
 * Japanese is the visible default. English is in the HTML with `hidden`
 * until {@link PairLocaleToggle} matches the site locale.
 *
 * @param params - Route slug.
 * @example GET /jisa/tokyo-new-york
 */
export default async function TimeDiffPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const pair = getPair(slug);
  if (!pair) notFound();

  const facts = computePairFacts(pair, new Date());
  const ja = pairCopy(facts, "ja");
  const en = pairCopy(facts, "en");
  const related = relatedPairs(pair, 6);

  return (
    <>
      <PairJsonLd slug={slug} title={ja.htmlTitle} description={ja.description} faqs={ja.faqs} breadcrumb={ja.breadcrumbCurrent} />
      <PairLocaleToggle />
      <div data-locale-panel="ja">
        <TimeDiffArticle copy={ja} facts={facts} related={related} locale="ja" />
      </div>
      <div data-locale-panel="en" hidden>
        <TimeDiffArticle copy={en} facts={facts} related={related} locale="en" />
      </div>
    </>
  );
}

function PairJsonLd({
  slug,
  title,
  description,
  faqs,
  breadcrumb,
}: {
  slug: string;
  title: string;
  description: string;
  faqs: Array<{ question: string; answer: string }>;
  breadcrumb: string;
}) {
  const site = getSiteUrl();
  const url = `${site}/jisa/${slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: title,
        description,
        inLanguage: "ja",
        isPartOf: { "@type": "WebSite", name: "あうとき (Autoki)", url: site },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "ホーム", item: `${site}/` },
          { "@type": "ListItem", position: 2, name: "時差", item: `${site}/jisa` },
          { "@type": "ListItem", position: 3, name: breadcrumb, item: url },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
      }}
    />
  );
}
