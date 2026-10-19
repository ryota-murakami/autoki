import type { MetadataRoute } from "next";
import { buildSitemapEntries } from "@/lib/i18n/paths";
import { getSiteUrl } from "@/lib/site";

/**
 * Public indexable routes in Japanese and English. Event pages stay out.
 *
 * English time-difference URLs sit beside `/jisa` so a query like
 * "Tokyo New York time difference" has a URL of its own. Both rows share
 * ja / en / x-default alternates.
 *
 * @returns Sitemap entries for both locales.
 * @example GET /sitemap.xml
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemapEntries(getSiteUrl(), new Date());
}
