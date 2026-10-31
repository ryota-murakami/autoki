import { blogSitemapEntries } from "@/lib/blog/posts";
import { buildSitemapEntries, type SitemapEntry } from "@/lib/i18n/paths";

/**
 * Public pages the sitemap already publishes, in that same order.
 *
 * {@link sitemap} returns this list. The `/llms.txt` overview links every
 * row, so a new use case, comparison, city pair, or diary post cannot show
 * up in the sitemap and stay invisible to agents. Event and API URLs are
 * not part of either source.
 *
 * @param site - Origin without a trailing slash.
 * @param lastModified - Stamp for the product rows. Diary rows keep the post date.
 * @returns Japanese URL, then English URL, then the diary.
 * @example
 * ```ts
 * publicPageEntries("https://autoki.app", new Date());
 * ```
 */
export function publicPageEntries(site: string, lastModified: Date): SitemapEntry[] {
  return [...buildSitemapEntries(site, lastModified), ...blogSitemapEntries(site)];
}
