import { blogSitemapEntries } from "../src/lib/blog/posts";
import { buildSitemapEntries } from "../src/lib/i18n/paths";

/**
 * Pathnames the sitemap already publishes, plus nothing else.
 *
 * The page sweep and the visual sweep both call this so a new guide, city
 * pair, or diary post is opened without editing the spec. Event URLs are
 * not in the sitemap; the flow specs open those.
 *
 * @returns Unique pathnames, Japanese, English, and Korean, with no query.
 * @example
 * ```ts
 * publicPaths();
 * ```
 */
export function publicPaths(): string[] {
  const site = "https://autoki.app";
  const stamped = new Date("2026-11-15T00:00:00.000Z");
  const rows = [...buildSitemapEntries(site, stamped), ...blogSitemapEntries(site)];
  const paths = rows.map((row) => new URL(row.url).pathname);
  return [...new Set(paths)];
}
