import type { Metadata } from "next";
import { alternativeCopy, alternativeIndexCopy } from "@/lib/alternatives/copy";
import { getAlternativeBySlug } from "@/lib/alternatives/meta";
import type { Locale } from "@/lib/i18n/messages";
import { alternativeIndexPath, alternativePath } from "@/lib/i18n/paths";
import { pageSocial } from "@/lib/seo";

/**
 * Title, description, canonical, and social tags for the comparison index.
 *
 * `/hikaku`, `/en/alternatives`, and `/ko/alternatives` call this. The absolute title keeps
 * the brand from being appended a second time by the layout template.
 *
 * @param locale - Page language.
 * @returns Next metadata for that index.
 * @example
 * ```ts
 * alternativeIndexMetadata("ja");
 * ```
 */
export function alternativeIndexMetadata(locale: Locale): Metadata {
  const copy = alternativeIndexCopy(locale);
  const path = alternativeIndexPath(locale);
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
 * Metadata for one comparison article.
 *
 * Unknown slugs return an empty object so the route can 404. Hreflang comes
 * from {@link pageSocial}, which omits a language that has no counterpart.
 *
 * @param slug - Locale-specific slug.
 * @param locale - Page language.
 * @returns Metadata, or `{}` when the slug is not in the catalog.
 * @example
 * ```ts
 * alternativePageMetadata("doodle", "en");
 * ```
 */
export function alternativePageMetadata(slug: string, locale: Locale): Metadata {
  const item = getAlternativeBySlug(slug, locale);
  const copy = item ? alternativeCopy(item.id, locale) : null;
  if (!item || !copy) return {};

  const path = alternativePath(slug, locale);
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
