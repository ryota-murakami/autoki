import fs from "node:fs";
import path from "node:path";
import type { Locale } from "@/lib/i18n/messages";
import {
  absoluteUrl,
  blogIndexPath,
  blogPostPath,
  type BlogSwitchPost,
  type HreflangAlternates,
  type SitemapEntry,
} from "@/lib/i18n/paths";
import { blocksToHtml, parseMarkdown, type Block } from "@/lib/blog/markdown";

const FILE_NAME = /^(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.(md|mdx)$/;

export type BlogPost = {
  slug: string;
  title: string;
  /** `YYYY-MM-DD`, a Japan calendar date. */
  date: string;
  /** Start of {@link BlogPost.date} in Asia/Tokyo. */
  publishedAt: string;
  description: string;
  tags: string[];
  lang: Locale;
  blocks: Block[];
};

/**
 * Newest first. The same calendar day stays alphabetical by slug.
 *
 * {@link listPosts} sorts with this before the index and the feed render.
 *
 * @param posts - Unsorted posts.
 * @returns A new array. The input is left as it was.
 * @example
 * ```ts
 * sortPostsNewestFirst(posts)[0]?.date;
 * ```
 */
export function sortPostsNewestFirst(posts: BlogPost[]): BlogPost[] {
  return [...posts].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.slug !== b.slug) return a.slug < b.slug ? -1 : 1;
    return 0;
  });
}

/**
 * Parse one Markdown file into a post, or throw a build-stopping error.
 *
 * {@link assemblePosts} calls this for every `.md` and `.mdx` file. A bad
 * `lang` or a date that disagrees with the filename fails the build so the
 * live site cannot advertise a broken URL.
 *
 * @param filename - Basename such as `2026-10-22-hello.md`.
 * @param locale - Folder the file was read from.
 * @param source - File contents, frontmatter included.
 * @returns The post. The slug is the filename without an extension.
 * @throws When the name, frontmatter, or locale does not match the rules in `content/blog/README.md`.
 * @example
 * ```ts
 * loadPostSource("2026-10-22-hello.md", "ja", source);
 * ```
 */
export function loadPostSource(filename: string, locale: Locale, source: string): BlogPost {
  const where = `content/blog/${locale}/${filename}`;
  const named = FILE_NAME.exec(filename);
  if (!named) {
    throw new Error(`${where}: filename must look like YYYY-MM-DD-slug.md`);
  }
  const fileDateRaw = named[1];
  // The filename regex's first group is the date when the name matches.
  /* v8 ignore next */
  const fileDate = fileDateRaw ?? "";
  const slug = filename.replace(/\.(md|mdx)$/, "");
  const split = splitFrontmatter(source);
  if (!split) throw new Error(`${where}: missing frontmatter`);

  const data = parseFrontmatter(split.raw, where);
  const title = requiredString(data, "title", where);
  const date = requiredString(data, "date", where);
  const description = requiredString(data, "description", where);
  const lang = requiredString(data, "lang", where);
  const tags = requiredTags(data, where);

  if (lang !== "ja" && lang !== "en") {
    throw new Error(`${where}: lang must be ja or en`);
  }
  // The folder is the source of truth for the URL. A mismatched lang would
  // publish Japanese copy on `/en/blog`.
  if (lang !== locale) {
    throw new Error(`${where}: lang is ${lang}, folder is ${locale}`);
  }
  if (!isRealDate(date)) {
    throw new Error(`${where}: date must be a real YYYY-MM-DD`);
  }
  if (date !== fileDate) {
    throw new Error(`${where}: date is ${date}, filename starts with ${fileDate}`);
  }

  return {
    slug,
    title,
    date,
    publishedAt: `${date}T00:00:00+09:00`,
    description,
    tags,
    lang,
    blocks: parseMarkdown(split.body),
  };
}

/**
 * Validate, dedupe, and sort an in-memory file list.
 *
 * {@link listPosts} reads the folder and passes the files here. Tests call
 * this directly with a bad file.
 *
 * @param locale - Folder language.
 * @param files - Basenames and contents.
 * @returns Posts, newest first.
 * @throws On a duplicate slug or an invalid file.
 * @example
 * ```ts
 * assemblePosts("ja", [{ filename, source }]);
 * ```
 */
export function assemblePosts(
  locale: Locale,
  files: Array<{ filename: string; source: string }>,
): BlogPost[] {
  const posts = files.map((file) => loadPostSource(file.filename, locale, file.source));
  const seen = new Set<string>();
  for (const post of posts) {
    // `hello.md` and `hello.mdx` would otherwise publish one URL twice.
    if (seen.has(post.slug)) {
      throw new Error(`content/blog/${locale}/${post.slug}: duplicate slug`);
    }
    seen.add(post.slug);
  }
  return sortPostsNewestFirst(posts);
}

/**
 * Posts for one language, newest first.
 *
 * The index, the article page, the feed, and the sitemap all call this.
 * `process.cwd()` is the project root on Vercel and in `pnpm test`, which
 * is where `content/blog` lives. Compiled files under `.next` are not a
 * reliable base path.
 *
 * @param locale - `ja` or `en`.
 * @returns Every valid post in that folder.
 * @example
 * ```ts
 * listPosts("ja")[0]?.slug;
 * ```
 */
export function listPosts(locale: Locale): BlogPost[] {
  if (process.env.NODE_ENV === "production") {
    const cached = productionCache.get(locale);
    if (cached) return cached;
  }
  const posts = assemblePosts(locale, readPostFiles(locale));
  if (process.env.NODE_ENV === "production") productionCache.set(locale, posts);
  return posts;
}

const productionRefCache = new Map<Locale, BlogSwitchPost[]>();

/**
 * Diary slugs for the site header, without parsing Markdown bodies.
 *
 * {@link SiteFrame} calls this on every page, including `/e/[id]`.
 * {@link listPosts} also reads the title and the body, which a cold
 * share page does not render. The filename is the slug and the date;
 * {@link loadPostSource} already rejects a file that disagrees.
 *
 * @param locale - Folder under `content/blog`.
 * @returns Newest first. A missing folder is an empty list.
 * @example
 * ```ts
 * listPostRefs("en")[0]?.slug;
 * ```
 */
export function listPostRefs(locale: Locale): BlogSwitchPost[] {
  if (process.env.NODE_ENV === "production") {
    const cached = productionRefCache.get(locale);
    if (cached) return cached;
  }
  const refs = readPostRefs(locale);
  if (process.env.NODE_ENV === "production") productionRefCache.set(locale, refs);
  return refs;
}

/**
 * Newest day first, then slug. Equal rows stay tied.
 *
 * {@link listPostRefs} sorts with this before it drops a duplicate slug.
 *
 * @param a - One header row.
 * @param b - The other header row.
 * @returns A sort comparator result.
 * @example
 * ```ts
 * comparePostRefs(
 *   { slug: "a", date: "2026-10-21", locale: "ja" },
 *   { slug: "b", date: "2026-10-22", locale: "ja" },
 * );
 * ```
 */
export function comparePostRefs(a: BlogSwitchPost, b: BlogSwitchPost): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  if (a.slug !== b.slug) return a.slug < b.slug ? -1 : 1;
  return 0;
}

/**
 * Header rows from filenames only.
 *
 * {@link listPostRefs} calls this. A directory that happens to match the
 * post filename is not a post. Two files with the same slug count once,
 * matching the URL {@link listPosts} would publish.
 *
 * @param locale - Folder language. Also stored on each row.
 * @returns Newest date first, then slug.
 */
function readPostRefs(locale: Locale): BlogSwitchPost[] {
  const dir = path.join(process.cwd(), "content", "blog", locale);
  if (!fs.existsSync(dir)) return [];
  const refs: BlogSwitchPost[] = [];
  for (const filename of fs.readdirSync(dir)) {
    const named = FILE_NAME.exec(filename);
    if (!named) continue;
    const date = named[1];
    // The date group is present whenever the filename regex matches.
    /* v8 ignore next */
    if (!date) continue;
    const full = path.join(dir, filename);
    // `2026-10-22-folder.md` as a directory is not a post.
    if (!fs.statSync(full).isFile()) continue;
    refs.push({
      slug: filename.replace(/\.(md|mdx)$/, ""),
      date,
      locale,
    });
  }
  refs.sort(comparePostRefs);
  const seen = new Set<string>();
  const unique: BlogSwitchPost[] = [];
  for (const ref of refs) {
    // `hello.md` and `hello.mdx` are one URL.
    if (seen.has(ref.slug)) continue;
    seen.add(ref.slug);
    unique.push(ref);
  }
  return unique;
}

/**
 * One post, or null when that language has no such file.
 *
 * Article pages call this and 404 when it returns null.
 *
 * @param slug - Filename without an extension.
 * @param locale - URL language.
 * @returns The post, or null.
 * @example
 * ```ts
 * getPost("2026-10-22-hello", "en");
 * ```
 */
export function getPost(slug: string, locale: Locale): BlogPost | null {
  return listPosts(locale).find((post) => post.slug === slug) ?? null;
}

/**
 * hreflang for the index (`slug` null) or one post.
 *
 * A language is listed only when that file exists, so a Japanese-only day
 * does not advertise an English URL that 404s. `x-default` stays Japanese
 * when the Japanese file exists. {@link blogArticleMetadata} calls this.
 *
 * @param slug - Post slug, or null for the index.
 * @param locale - Page being rendered. Picks the canonical.
 * @returns Relative alternates. Next resolves them with `metadataBase`.
 * @example
 * ```ts
 * blogHreflang("2026-10-22-hello", "ja");
 * ```
 */
export function blogHreflang(slug: string | null, locale: Locale): HreflangAlternates {
  const jaExists = slug === null || getPost(slug, "ja") !== null;
  const enExists = slug === null || getPost(slug, "en") !== null;
  return blogHreflangFor(slug, locale, { ja: jaExists, en: enExists });
}

/**
 * Same shape as {@link blogHreflang} from an explicit presence map.
 *
 * Tests cover a missing translation without adding a one-language file.
 *
 * @param slug - Post slug, or null for `/blog`.
 * @param locale - Canonical language.
 * @param presence - Which language files exist.
 * @returns Relative canonical and languages.
 * @example
 * ```ts
 * blogHreflangFor("hello", "en", { ja: false, en: true });
 * ```
 */
export function blogHreflangFor(
  slug: string | null,
  locale: Locale,
  presence: { ja: boolean; en: boolean },
): HreflangAlternates {
  const ja = slug ? blogPostPath(slug, "ja") : blogIndexPath("ja");
  const en = slug ? blogPostPath(slug, "en") : blogIndexPath("en");
  const canonical = locale === "en" ? en : ja;
  return {
    canonical,
    languages: {
      ...(presence.ja ? { ja } : {}),
      ...(presence.en ? { en } : {}),
      "x-default": presence.ja ? ja : en,
    },
  };
}

/**
 * Sitemap rows for the two indexes and every post that exists.
 *
 * {@link sitemap} appends these after the product routes. `lastModified`
 * is the post's Japan calendar date, not the build clock.
 *
 * @param site - Origin without a trailing slash.
 * @returns Japanese URL then English URL where that file exists.
 * @example
 * ```ts
 * blogSitemapEntries("https://autoki.app");
 * ```
 */
export function blogSitemapEntries(site: string): SitemapEntry[] {
  const jaPosts = listPosts("ja");
  const enPosts = listPosts("en");
  const newest = sortPostsNewestFirst([...jaPosts, ...enPosts])[0];
  const indexModified = newest ? new Date(newest.publishedAt) : new Date("2026-10-22T00:00:00+09:00");
  const rows: SitemapEntry[] = [];

  for (const locale of ["ja", "en"] as const) {
    const path = blogIndexPath(locale);
    rows.push({
      url: absoluteUrl(site, path),
      lastModified: indexModified,
      changeFrequency: "weekly",
      priority: 0.6,
      alternates: { languages: absoluteLanguages(site, blogHreflang(null, locale)) },
    });
  }

  const slugs = sortPostsNewestFirst([...jaPosts, ...enPosts]).map((post) => post.slug);
  const uniqueSlugs = [...new Set(slugs)];
  // getPost re-reads every diary file. The lists above are already loaded.
  const jaBySlug = new Map(jaPosts.map((post) => [post.slug, post]));
  const enBySlug = new Map(enPosts.map((post) => [post.slug, post]));
  for (const slug of uniqueSlugs) {
    const presence = { ja: jaBySlug.has(slug), en: enBySlug.has(slug) };
    for (const locale of ["ja", "en"] as const) {
      const post = locale === "ja" ? jaBySlug.get(slug) : enBySlug.get(slug);
      if (!post) continue;
      rows.push({
        url: absoluteUrl(site, blogPostPath(slug, locale)),
        lastModified: new Date(post.publishedAt),
        changeFrequency: "monthly",
        priority: 0.4,
        alternates: {
          languages: absoluteLanguages(site, blogHreflangFor(slug, locale, presence)),
        },
      });
    }
  }

  return rows;
}

/** HTML of a post body. RSS uses this; the page renders React nodes. */
export function postBodyHtml(post: BlogPost): string {
  return blocksToHtml(post.blocks);
}

const productionCache = new Map<Locale, BlogPost[]>();

function readPostFiles(locale: Locale): Array<{ filename: string; source: string }> {
  const dir = path.join(process.cwd(), "content", "blog", locale);
  if (!fs.existsSync(dir)) return [];
  const filenames = fs.readdirSync(dir);
  const files: Array<{ filename: string; source: string }> = [];
  for (const filename of filenames) {
    // Notes and editor files are not posts. `.md` and `.mdx` publish.
    if (!filename.endsWith(".md") && !filename.endsWith(".mdx")) continue;
    const full = path.join(dir, filename);
    if (!fs.statSync(full).isFile()) continue;
    const source = fs.readFileSync(full, "utf8").replace(/^\uFEFF/, "");
    files.push({ filename, source });
  }
  return files;
}

function absoluteLanguages(
  site: string,
  alternates: HreflangAlternates,
): HreflangAlternates["languages"] {
  return {
    ...(alternates.languages.ja ? { ja: absoluteUrl(site, alternates.languages.ja) } : {}),
    ...(alternates.languages.en ? { en: absoluteUrl(site, alternates.languages.en) } : {}),
    "x-default": absoluteUrl(site, alternates.languages["x-default"]),
  };
}

function splitFrontmatter(source: string): { raw: string; body: string } | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source);
  if (!match) return null;
  const raw = match[1];
  // The frontmatter group is present whenever the opening fence matches.
  /* v8 ignore next */
  const frontmatter = raw ?? "";
  return { raw: frontmatter, body: source.slice(match[0].length) };
}

function parseFrontmatter(raw: string, where: string): Record<string, string | string[]> {
  const lines = raw.split(/\r?\n/);
  const data: Record<string, string | string[]> = {};
  let index = 0;
  while (index < lines.length) {
    const rawLine = lines[index];
    // The loop index stays inside the split lines.
    /* v8 ignore next */
    const line = rawLine ?? "";
    if (!line.trim()) {
      index += 1;
      continue;
    }
    const field = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line);
    if (!field) throw new Error(`${where}: bad frontmatter line: ${line}`);
    const keyRaw = field[1];
    const restRaw = field[2];
    // Both groups exist when the field regex matches.
    /* v8 ignore next */
    const key = keyRaw ?? "";
    /* v8 ignore next */
    const rest = restRaw ?? "";
    if (rest === "") {
      const items: string[] = [];
      index += 1;
      while (index < lines.length) {
        const rawItem = lines[index];
        // The loop index stays inside the split lines.
        /* v8 ignore next */
        const itemLine = rawItem ?? "";
        if (!/^\s+-\s+/.test(itemLine)) break;
        items.push(unquote(itemLine.replace(/^\s+-\s+/, "")));
        index += 1;
      }
      data[key] = items;
      continue;
    }
    if (rest.startsWith("[") && rest.endsWith("]")) {
      data[key] = rest
        .slice(1, -1)
        .split(",")
        .map((item) => unquote(item))
        .filter((item) => item.length > 0);
      index += 1;
      continue;
    }
    data[key] = unquote(rest);
    index += 1;
  }
  return data;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
  }
  return trimmed;
}

function requiredString(
  data: Record<string, string | string[]>,
  key: string,
  where: string,
): string {
  const value = data[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${where}: ${key} is empty`);
  }
  return value.trim();
}

function requiredTags(data: Record<string, string | string[]>, where: string): string[] {
  const value = data.tags;
  if (!Array.isArray(value)) throw new Error(`${where}: tags is missing`);
  if (value.some((tag) => tag.trim() === "")) throw new Error(`${where}: tags has an empty item`);
  return value.map((tag) => tag.trim());
}

function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
}
