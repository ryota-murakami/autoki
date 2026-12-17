import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/messages";
import { occasionIndexPath, occasionPath } from "@/lib/i18n/paths";
import { occasionCopy, occasionIndexCopy } from "@/lib/occasions/copy";
import { withDosokaiSeason } from "@/lib/occasions/dosokai-season";
import { getOccasionBySlug } from "@/lib/occasions/meta";
import { withShinnenkaiSeason } from "@/lib/occasions/shinnenkai-season";
import type { OccasionPageCopy } from "@/lib/occasions/types";
import { pageSocial } from "@/lib/seo";

/**
 * Title, description, canonical, and social tags for the use-case index.
 *
 * `/tsukaikata`, `/en/use-cases`, and `/ko/use-cases` call this. The absolute title keeps
 * the brand in the tab without the layout appending it a second time.
 *
 * @param locale - Page language.
 * @returns Next metadata for that index.
 * @example
 * ```ts
 * occasionIndexMetadata("ja");
 * ```
 */
export function occasionIndexMetadata(locale: Locale): Metadata {
  const copy = occasionIndexCopy(locale);
  const path = occasionIndexPath(locale);
  return {
    title: { absolute: copy.htmlTitle },
    description: copy.description,
    ...pageSocial(locale, {
      title: copy.htmlTitle,
      description: copy.description,
      path,
    }),
  };
}

/**
 * Metadata for one use-case article.
 *
 * Unknown slugs return an empty object so the route can 404. Hreflang comes
 * from {@link pageSocial}, which omits a language that has no counterpart.
 *
 * @param slug - Locale-specific slug.
 * @param locale - Page language.
 * @param now - Clock for the 新年会 year and the 同窓会 年末年始. Other guides ignore it.
 * @returns Metadata, or `{}` when the slug is not in the catalog.
 * @example
 * ```ts
 * occasionPageMetadata("bonenkai", "ja");
 * ```
 */
export function occasionPageMetadata(slug: string, locale: Locale, now = new Date()): Metadata {
  const occasion = getOccasionBySlug(slug, locale);
  const copy = occasion ? occasionCopy(occasion.id, locale) : null;
  if (!occasion || !copy) return {};

  const shown = seasonalCopy(occasion.id, locale, copy, now);
  const path = occasionPath(slug, locale);
  return {
    title: { absolute: shown.htmlTitle },
    description: shown.description,
    ...pageSocial(locale, {
      title: shown.htmlTitle,
      description: shown.description,
      path,
    }),
  };
}

/**
 * Japanese guides whose title names a date that has to move with the calendar.
 *
 * {@link occasionPageMetadata} calls this. Korean and English pages keep the
 * static copy, including 신년회 and the English reunion page.
 *
 * @param id - Catalog id.
 * @param locale - Page language.
 * @param copy - Static copy for that page.
 * @param now - Instant used to pick the year.
 * @returns Copy for the title and description.
 */
function seasonalCopy(
  id: string,
  locale: Locale,
  copy: OccasionPageCopy,
  now: Date,
): OccasionPageCopy {
  if (locale !== "ja") return copy;
  if (id === "shinnenkai") return withShinnenkaiSeason(copy, now).copy;
  if (id === "reunion") return withDosokaiSeason(copy, now).copy;
  return copy;
}
