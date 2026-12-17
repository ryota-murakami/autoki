import { InternalLink as Link } from "@/components/internal-link";
import type { Locale } from "@/lib/i18n/messages";
import { absoluteUrl, homePath, meetingPlannerPath, timeDiffIndexPath, timeDiffPairPath } from "@/lib/i18n/paths";
import { plannerCopy } from "@/lib/meeting-planner/copy";
import { indexCopy } from "@/lib/time-diff/copy";
import { computePairFacts, formatDuration } from "@/lib/time-diff/compute";
import { pairsByGroup, type CityPair } from "@/lib/time-diff/pairs";
import { getSiteUrl } from "@/lib/site";

/**
 * Index of every time-difference pair, in one language.
 *
 * `/jisa` and `/en/time-difference` both render this. The gap shown next
 * to each link is the live offset so the index is more than a list of URLs.
 *
 * @param locale - Which names, headings, and links to print.
 * @example
 * ```tsx
 * <TimeDiffIndexView locale="en" />
 * ```
 */
export function TimeDiffIndexView({ locale }: { locale: Locale }) {
  const now = new Date();
  const groups = pairsByGroup();
  const gaps = new Map(
    [...groups.tokyo, ...groups.global].map((pair) => [
      pair.slug,
      computePairFacts(pair, now).diffMinutes,
    ]),
  );
  const copy = indexCopy(locale);
  const site = getSiteUrl();
  const indexPath = timeDiffIndexPath(locale);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: copy.h1,
    description: copy.lead,
    url: absoluteUrl(site, indexPath),
    inLanguage: locale,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: groups.tokyo.length + groups.global.length,
      itemListElement: [...groups.tokyo, ...groups.global].map((pair, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name:
          locale === "en"
            ? `${pair.a.nameEn} to ${pair.b.nameEn} time difference`
            : `${pair.a.nameJa}と${pair.b.nameJa}の時差`,
        url: absoluteUrl(site, timeDiffPairPath(pair.slug, locale)),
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
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <nav className="text-sm text-slate-500 dark:text-slate-400">
          <Link href={homePath(locale)} className="hover:text-emerald-700 dark:hover:text-emerald-300">
            {locale === "en" ? "Home" : "ホーム"}
          </Link>
          <span aria-hidden="true"> / </span>
          <span className="text-slate-700 dark:text-slate-300">{copy.h1}</span>
        </nav>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {copy.h1}
        </h1>
        <p className="mt-4 leading-7 text-slate-700 dark:text-slate-300">{copy.lead}</p>
        <p className="mt-4">
          <Link
            href={meetingPlannerPath(locale)}
            className="font-medium text-emerald-700 hover:underline dark:text-emerald-300"
          >
            {plannerCopy(locale).indexLink}
          </Link>
        </p>
        <PairGroup heading={copy.tokyoHeading} pairs={groups.tokyo} gaps={gaps} locale={locale} />
        <PairGroup heading={copy.globalHeading} pairs={groups.global} gaps={gaps} locale={locale} />
      </div>
    </>
  );
}

/**
 * Hour gap for one pair on the index.
 *
 * The map is built from the same pairs this list renders, so a missing
 * slug does not occur. The fallback keeps the label at zero if it did.
 *
 * @param gaps - Slug to minute difference.
 * @param slug - Pair slug.
 * @returns Minutes, or 0 when the slug is absent.
 */
function listedGap(gaps: Map<string, number>, slug: string): number {
  const gap = gaps.get(slug);
  /* v8 ignore next */
  return gap ?? 0;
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
  locale: Locale;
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
                href={timeDiffPairPath(pair.slug, locale)}
                className="flex items-baseline justify-between gap-4 px-4 py-3 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              >
                <span className="font-medium text-slate-900 dark:text-white">{name}</span>
                <span className="shrink-0 text-sm text-slate-500 dark:text-slate-400">
                  {gapLabel(listedGap(gaps, pair.slug), locale)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function gapLabel(diffMinutes: number, locale: Locale): string {
  if (diffMinutes === 0) return locale === "ja" ? "時差なし" : "No difference";
  const duration = formatDuration(diffMinutes, locale);
  if (locale === "ja") return diffMinutes < 0 ? `${duration}遅れ` : `${duration}進み`;
  return diffMinutes < 0 ? `${duration} behind` : `${duration} ahead`;
}
