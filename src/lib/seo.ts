import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/messages";
import { hreflangAlternates } from "@/lib/i18n/paths";
import {
  EN_OG_IMAGE_ALT,
  EN_OG_IMAGE_PATH,
  KO_OG_IMAGE_ALT,
  KO_OG_IMAGE_PATH,
  OG_IMAGE_ALT,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
} from "@/lib/site";

type OgImage = {
  url: string;
  width: number;
  height: number;
  alt: string;
};

/**
 * Social image for one locale. English pages must not reuse the Japanese card.
 *
 * @param locale - Page locale.
 * @returns The 1200×630 card used in Open Graph and Twitter metadata.
 * @example
 * ```ts
 * ogImage("en").url;
 * ```
 */
export function ogImage(locale: Locale): OgImage {
  if (locale === "en") {
    return {
      url: EN_OG_IMAGE_PATH,
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      alt: EN_OG_IMAGE_ALT,
    };
  }
  if (locale === "ko") {
    return {
      url: KO_OG_IMAGE_PATH,
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      alt: KO_OG_IMAGE_ALT,
    };
  }
  return {
    url: OG_IMAGE_PATH,
    width: OG_IMAGE_WIDTH,
    height: OG_IMAGE_HEIGHT,
    alt: OG_IMAGE_ALT,
  };
}

/** Open Graph locale tag. Korean is `ko_KR`. */
export function openGraphLocale(locale: Locale): "ja_JP" | "en_US" | "ko_KR" {
  if (locale === "en") return "en_US";
  if (locale === "ko") return "ko_KR";
  return "ja_JP";
}

/**
 * Canonical, hreflang, and social cards for one public page.
 *
 * Pair pages, the time-difference index, and create layouts call this so
 * English and Japanese stay paired. Event pages add `noindex` themselves.
 *
 * @param locale - Locale of the page being rendered.
 * @param opts - Title, description, and path for that locale.
 * @returns The metadata fields Next merges onto the layout.
 * @example
 * ```ts
 * pageSocial("en", { title: "Autoki", description: "...", path: "/en" });
 * ```
 */
export function pageSocial(
  locale: Locale,
  opts: { title: string; description: string; path: string },
): Pick<Metadata, "alternates" | "openGraph" | "twitter"> {
  const image = ogImage(locale);
  return {
    alternates: hreflangAlternates(opts.path),
    openGraph: {
      type: "website",
      locale: openGraphLocale(locale),
      alternateLocale: (["ja_JP", "en_US", "ko_KR"] as const).filter(
        (code) => code !== openGraphLocale(locale),
      ),
      url: opts.path,
      title: opts.title,
      description: opts.description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: opts.title,
      description: opts.description,
      images: [image.url],
    },
  };
}
