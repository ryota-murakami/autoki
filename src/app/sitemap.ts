import type { MetadataRoute } from "next";
import { publicPageEntries } from "@/lib/public-pages";
import { getSiteUrl } from "@/lib/site";

/**
 * Public indexable routes in Japanese, English, and Korean. Event pages stay out.
 *
 * English time-difference URLs sit beside `/jisa` so a query like
 * "Tokyo New York time difference" has a URL of its own. Comparison URLs
 * (`/hikaku`, `/en/alternatives`, `/ko/alternatives`) come from the same route list. Diary URLs
 * come from `content/blog`. {@link publicPageEntries} is also what
 * `/llms.txt` links, so the two lists cannot drift.
 *
 * @returns Sitemap entries for both locales, then the blog.
 * @example GET /sitemap.xml
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return publicPageEntries(getSiteUrl(), new Date());
}
