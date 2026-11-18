import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/messages";
import { occasionIndexPath, occasionPath } from "@/lib/i18n/paths";
import { occasionCopy, occasionIndexCopy } from "@/lib/occasions/copy";
import { getOccasionBySlug } from "@/lib/occasions/meta";
import { pageSocial } from "@/lib/seo";

/**
 * Title, description, canonical, and social tags for the use-case index.
 *
 * `/tsukaikata` and `/en/use-cases` both call this. The absolute title keeps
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
 * @returns Metadata, or `{}` when the slug is not in the catalog.
 * @example
 * ```ts
 * occasionPageMetadata("bonenkai", "ja");
 * ```
 */
export function occasionPageMetadata(slug: string, locale: Locale): Metadata {
  const content = locale === "en" ? "en" : "ja";
  const occasion = getOccasionBySlug(slug, content);
  const copy = occasion ? occasionCopy(occasion.id, locale) : null;
  if (!occasion || !copy) return {};

  const path = occasionPath(slug, locale);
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
