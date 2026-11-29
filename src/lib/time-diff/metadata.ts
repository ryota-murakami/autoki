import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/messages";
import { timeDiffIndexPath, timeDiffPairPath } from "@/lib/i18n/paths";
import { pageSocial } from "@/lib/seo";
import { indexCopy, pairCopy } from "@/lib/time-diff/copy";
import { computePairFacts, timeDiffInstant } from "@/lib/time-diff/compute";
import { getPair } from "@/lib/time-diff/pairs";

/**
 * Title, description, and hreflang for the time-difference index.
 *
 * Both `/jisa` and `/en/time-difference` call this. The copy comes from
 * {@link indexCopy} so the hub targets the same queries as the articles.
 *
 * @param locale - Page locale.
 * @returns Next metadata for that index URL.
 * @example
 * ```ts
 * timeDiffIndexMetadata("en");
 * ```
 */
export function timeDiffIndexMetadata(locale: Locale): Metadata {
  const copy = indexCopy(locale);
  const path = timeDiffIndexPath(locale);
  return {
    title: copy.title,
    description: copy.description,
    ...pageSocial(locale, {
      title: copy.title,
      description: copy.description,
      path,
    }),
  };
}

/**
 * Unique metadata for one city pair, in one locale.
 *
 * Unknown slugs return an empty object so the route can 404. Facts are
 * computed at request or revalidate time, same as the article body.
 *
 * @param slug - Catalog slug such as `tokyo-new-york`.
 * @param locale - Page locale.
 * @returns Metadata, or `{}` when the slug is not in the catalog.
 * @example
 * ```ts
 * timeDiffPairMetadata("tokyo-new-york", "en");
 * ```
 */
export function timeDiffPairMetadata(slug: string, locale: Locale): Metadata {
  const pair = getPair(slug);
  if (!pair) return {};

  const facts = computePairFacts(pair, timeDiffInstant());
  const copy = pairCopy(facts, locale);
  const path = timeDiffPairPath(slug, locale);
  return {
    title: copy.htmlTitle,
    description: copy.description,
    ...pageSocial(locale, {
      title: copy.htmlTitle,
      description: copy.description,
      path,
    }),
  };
}
