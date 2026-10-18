import type { Metadata } from "next";
import Link from "next/link";
import { PairLocaleToggle } from "@/components/pair-locale-toggle";
import { indexCopy } from "@/lib/time-diff/copy";
import { computePairFacts, formatDuration } from "@/lib/time-diff/compute";
import { pairsByGroup, type CityPair } from "@/lib/time-diff/pairs";
import { getSiteUrl } from "@/lib/site";

export const revalidate = 86_400;

const PATH = "/jisa";

export const metadata: Metadata = {
  title: "都市別の時差一覧",
  description:
    "東京とニューヨーク、ロンドン、シンガポール、シドニーなど主要都市の時差。サマータイム、24時間の対照、会議が重なる時間。City time differences with daylight saving.",
  alternates: {
    canonical: PATH,
    languages: { ja: PATH, en: PATH, "x-default": PATH },
  },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    alternateLocale: ["en_US"],
    url: PATH,
    title: "都市別の時差一覧",
    description:
      "東京と海外の主要都市の時差。サマータイムでの変化と、会議が重なる時間。",
  },
  twitter: {
    card: "summary_large_image",
    title: "都市別の時差一覧",
    description: "東京と海外の主要都市の時差。サマータイムと会議しやすい時間。",
  },
};

/**
 * Index of every time-difference pair.
 *
 * Lists Tokyo-origin pages separately from the other global pairs and
 * stamps the current gap so the index is not only a list of links.
 *
 * @example GET /jisa
 */
export default function TimeDiffIndexPage() {
  const now = new Date();
  const groups = pairsByGroup();
  const gaps = new Map(
    [...groups.tokyo, ...groups.global].map((pair) => [
      pair.slug,
      computePairFacts(pair, now).diffMinutes,
    ]),
  );
  const ja = indexCopy("ja");
  const en = indexCopy("en");
  const site = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: ja.h1,
    description: ja.lead,
    url: `${site}${PATH}`,
    inLanguage: "ja",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: groups.tokyo.length + groups.global.length,
      itemListElement: [...groups.tokyo, ...groups.global].map((pair, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: `${pair.a.nameJa}と${pair.b.nameJa}の時差`,
        url: `${site}/jisa/${pair.slug}`,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <PairLocaleToggle />
      <IndexBody copy={ja} groups={groups} gaps={gaps} locale="ja" />
      <div data-locale-panel="en" hidden>
        <IndexBody copy={en} groups={groups} gaps={gaps} locale="en" />
      </div>
    </>
  );
}

function IndexBody({
  copy,
  groups,
  gaps,
  locale,
}: {
  copy: ReturnType<typeof indexCopy>;
  groups: { tokyo: CityPair[]; global: CityPair[] };
  gaps: Map<string, number>;
  locale: "ja" | "en";
}) {
  return (
    <div data-locale-panel={locale === "ja" ? "ja" : undefined} className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <nav className="text-sm text-slate-500">
        <Link href="/" className="hover:text-emerald-700">
          {locale === "en" ? "Home" : "ホーム"}
        </Link>
        <span aria-hidden="true"> / </span>
        <span className="text-slate-700 dark:text-slate-300">{copy.h1}</span>
      </nav>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{copy.h1}</h1>
      <p className="mt-4 leading-7 text-slate-700 dark:text-slate-300">{copy.lead}</p>
      <PairGroup heading={copy.tokyoHeading} pairs={groups.tokyo} gaps={gaps} locale={locale} />
      <PairGroup heading={copy.globalHeading} pairs={groups.global} gaps={gaps} locale={locale} />
    </div>
  );
}

function PairGroup({
  heading,
  pairs,
  gaps,
  locale,
}: {
  heading: string;
  pairs: CityPair[];
  gaps: Map<string, number>;
  locale: "ja" | "en";
}) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{heading}</h2>
      <ul className="mt-4 divide-y divide-slate-200 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {pairs.map((pair) => {
          const name =
            locale === "en"
              ? `${pair.a.nameEn} × ${pair.b.nameEn}`
              : `${pair.a.nameJa} × ${pair.b.nameJa}`;
          return (
            <li key={pair.slug}>
              <Link
                href={`/jisa/${pair.slug}`}
                className="flex items-baseline justify-between gap-4 px-4 py-3 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              >
                <span className="font-medium text-slate-900 dark:text-white">{name}</span>
                <span className="shrink-0 text-sm text-slate-500">
                  {gapLabel(gaps.get(pair.slug) ?? 0, locale)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function gapLabel(diffMinutes: number, locale: "ja" | "en"): string {
  if (diffMinutes === 0) return locale === "ja" ? "時差なし" : "No difference";
  const duration = formatDuration(diffMinutes, locale);
  if (locale === "ja") return diffMinutes < 0 ? `${duration}遅れ` : `${duration}進み`;
  return diffMinutes < 0 ? `${duration} behind` : `${duration} ahead`;
}
