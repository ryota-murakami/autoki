import type { MetadataRoute } from "next";
import { blogSitemapEntries } from "@/lib/blog/posts";
import { buildSitemapEntries } from "@/lib/i18n/paths";
import { getSiteUrl } from "@/lib/site";

/**
 * Public indexable routes in Japanese and English. Event pages stay out.
 *
 * English time-difference URLs sit beside `/jisa` so a query like
 * "Tokyo New York time difference" has a URL of its own. Comparison URLs
 * (`/hikaku`, `/en/alternatives`) come from the same route list. Diary URLs
 * come from `content/blog` via {@link blogSitemapEntries}.
 *
 * @returns Sitemap entries for both locales, then the blog.
 * @example GET /sitemap.xml
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = getSiteUrl();
  return [...buildSitemapEntries(site, new Date()), ...blogSitemapEntries(site)];
}
