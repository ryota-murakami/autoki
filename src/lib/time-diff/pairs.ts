import { cityById, type City } from "@/lib/time-diff/cities";

export type CityPair = {
  slug: string;
  a: City;
  b: City;
};

const PAIR_IDS: Array<[string, string]> = [
  ["tokyo", "seoul"],
  ["tokyo", "shanghai"],
  ["tokyo", "hong-kong"],
  ["tokyo", "taipei"],
  ["tokyo", "singapore"],
  ["tokyo", "bangkok"],
  ["tokyo", "jakarta"],
  ["tokyo", "manila"],
  ["tokyo", "ho-chi-minh"],
  ["tokyo", "kuala-lumpur"],
  ["tokyo", "bangalore"],
  ["tokyo", "dubai"],
  ["tokyo", "sydney"],
  ["tokyo", "melbourne"],
  ["tokyo", "auckland"],
  ["tokyo", "london"],
  ["tokyo", "paris"],
  ["tokyo", "berlin"],
  ["tokyo", "new-york"],
  ["tokyo", "toronto"],
  ["tokyo", "chicago"],
  ["tokyo", "los-angeles"],
  ["tokyo", "san-francisco"],
  ["tokyo", "vancouver"],
  ["tokyo", "honolulu"],
  ["tokyo", "sao-paulo"],
  ["london", "new-york"],
  ["london", "los-angeles"],
  ["london", "singapore"],
  ["london", "sydney"],
  ["london", "paris"],
  ["london", "dubai"],
  ["london", "bangalore"],
  ["new-york", "los-angeles"],
  ["new-york", "singapore"],
  ["new-york", "sydney"],
  ["new-york", "paris"],
  ["new-york", "sao-paulo"],
  ["singapore", "sydney"],
  ["seoul", "new-york"],
  ["shanghai", "new-york"],
  ["berlin", "new-york"],
  ["san-francisco", "london"],
  ["toronto", "london"],
  ["sydney", "los-angeles"],
  ["hong-kong", "london"],
  ["bangalore", "new-york"],
  ["seoul", "london"],
  ["paris", "singapore"],
  ["chicago", "london"],
  ["auckland", "london"],
  ["dubai", "singapore"],
];

function buildPair(aId: string, bId: string): CityPair {
  const a = cityById(aId);
  const b = cityById(bId);
  // PAIR_IDS only lists cities in the catalog. A bad id would throw at import.
  /* v8 ignore next 3 */
  if (!a || !b) {
    throw new Error(`Unknown city pair ${aId}-${bId}`);
  }
  return { slug: `${aId}-${bId}`, a, b };
}

export const PAIRS: CityPair[] = PAIR_IDS.map(([a, b]) => buildPair(a, b));

const BY_SLUG = new Map(PAIRS.map((pair) => [pair.slug, pair]));

/**
 * Resolve one indexable pair from its public slug.
 *
 * The time-difference route calls this from `generateMetadata` and the page.
 *
 * @param slug - Path segment such as `tokyo-new-york`.
 * @returns The pair, or undefined so the route can 404.
 * @example
 * ```ts
 * getPair("tokyo-singapore")?.b.timeZone;
 * ```
 */
export function getPair(slug: string): CityPair | undefined {
  return BY_SLUG.get(slug);
}

/**
 * Other indexable pairs that share either city, for internal links.
 *
 * Pair pages call this so crawlers can move between related comparisons
 * instead of dead-ending on one URL.
 *
 * @param pair - The page currently being rendered.
 * @param limit - Maximum links to return.
 * @returns Related pairs, Tokyo-origin links first.
 * @example
 * ```ts
 * relatedPairs(getPair("tokyo-new-york")!, 6);
 * ```
 */
export function relatedPairs(pair: CityPair, limit = 6): CityPair[] {
  return PAIRS.filter((candidate) => {
    if (candidate.slug === pair.slug) return false;
    const ids = new Set([candidate.a.id, candidate.b.id]);
    return ids.has(pair.a.id) || ids.has(pair.b.id);
  })
    .sort((left, right) => {
      const leftTokyo = left.a.id === "tokyo" ? 0 : 1;
      const rightTokyo = right.a.id === "tokyo" ? 0 : 1;
      if (leftTokyo !== rightTokyo) return leftTokyo - rightTokyo;
      return left.slug.localeCompare(right.slug);
    })
    .slice(0, limit);
}

/**
 * Split the catalog into Japan-origin pages and the other global pairs.
 *
 * The `/jisa` index renders the two groups as separate lists.
 *
 * @returns Tokyo pairs, then everything else, in catalog order.
 * @example
 * ```ts
 * pairsByGroup().tokyo.length;
 * ```
 */
export function pairsByGroup(): { tokyo: CityPair[]; global: CityPair[] } {
  return {
    tokyo: PAIRS.filter((pair) => pair.a.id === "tokyo"),
    global: PAIRS.filter((pair) => pair.a.id !== "tokyo"),
  };
}

/**
 * Create-flow URL with both IANA zones and a suggested event title.
 *
 * Pair pages link here. {@link parseCreatePrefill} on `/create` reads
 * `tz`, `with`, and `title`.
 *
 * @param pair - Cities the visitor was comparing.
 * @param locale - `en` sends the visitor to `/create`. `ja` sends them to `/ja/create`.
 * @returns Relative create URL for that locale.
 * @example
 * ```ts
 * createEventHref(getPair("tokyo-new-york")!, "en");
 * ```
 */
export function createEventHref(pair: CityPair, locale: "ja" | "en" = "ja"): string {
  const title =
    locale === "en"
      ? `${pair.a.nameEn} × ${pair.b.nameEn}`
      : `${pair.a.nameJa} × ${pair.b.nameJa}`;
  const params = new URLSearchParams({
    tz: pair.a.timeZone,
    with: pair.b.timeZone,
    title,
  });
  const base = locale === "en" ? "/create" : "/ja/create";
  return `${base}?${params.toString()}`;
}
