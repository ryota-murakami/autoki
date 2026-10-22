import { blogCopy, blogCtaHref } from "@/lib/blog/copy";
import { escapeXml } from "@/lib/blog/markdown";
import { listPosts, postBodyHtml, type BlogPost } from "@/lib/blog/posts";
import type { Locale } from "@/lib/i18n/messages";
import { absoluteUrl, blogFeedPath, blogIndexPath, blogPostPath } from "@/lib/i18n/paths";
import { getSiteUrl } from "@/lib/site";

/**
 * RSS 2.0 for one language.
 *
 * `/blog/feed.xml` and `/en/blog/feed.xml` return this. Items are newest
 * first, capped so a long diary stays a small feed. The sign-off and the
 * create link are appended because the page adds them outside the Markdown.
 *
 * @param locale - Feed language.
 * @param site - Origin without a trailing slash.
 * @param posts - Already sorted newest first.
 * @returns An XML document.
 * @example
 * ```ts
 * renderBlogFeed("ja", "https://autoki.app", listPosts("ja"));
 * ```
 */
export function renderBlogFeed(locale: Locale, site: string, posts: BlogPost[]): string {
  const copy = blogCopy(locale);
  const index = absoluteUrl(site, blogIndexPath(locale));
  const self = absoluteUrl(site, blogFeedPath(locale));
  const newest = posts[0];
  const lastBuild = newest
    ? new Date(newest.publishedAt).toUTCString()
    : new Date("2026-10-22T00:00:00+09:00").toUTCString();
  const items = posts.slice(0, 50).map((post) => renderItem(post, locale, site)).join("");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    "<channel>",
    `<title>${escapeXml(copy.feedTitle)}</title>`,
    `<link>${escapeXml(index)}</link>`,
    `<description>${escapeXml(copy.indexDescription)}</description>`,
    `<language>${locale}</language>`,
    `<lastBuildDate>${lastBuild}</lastBuildDate>`,
    `<atom:link href="${escapeXml(self)}" rel="self" type="application/rss+xml"/>`,
    items,
    "</channel>",
    "</rss>",
    "",
  ].join("\n");
}

/**
 * `Response` for a locale feed.
 *
 * The route handlers under `blog/feed.xml` call this. The body is the
 * document from {@link renderBlogFeed}.
 *
 * @param locale - `ja` or `en`.
 * @returns `application/rss+xml`.
 * @example
 * ```ts
 * blogFeedResponse("en");
 * ```
 */
export function blogFeedResponse(locale: Locale): Response {
  const xml = renderBlogFeed(locale, getSiteUrl(), listPosts(locale));
  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
    },
  });
}

function renderItem(post: BlogPost, locale: Locale, site: string): string {
  const copy = blogCopy(locale);
  const url = absoluteUrl(site, blogPostPath(post.slug, locale));
  const cta = absoluteUrl(site, blogCtaHref(locale));
  const html = `${postBodyHtml(post)}<p>${escapeXml(copy.signature)}</p><p><a href="${escapeXml(cta)}">${escapeXml(copy.cta)}</a></p>`;
  return [
    "<item>",
    `<title>${escapeXml(post.title)}</title>`,
    `<link>${escapeXml(url)}</link>`,
    `<guid isPermaLink="true">${escapeXml(url)}</guid>`,
    `<pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>`,
    `<description>${escapeXml(post.description)}</description>`,
    `<dc:creator>Max</dc:creator>`,
    `<content:encoded>${escapeXml(html)}</content:encoded>`,
    "</item>",
  ].join("");
}
