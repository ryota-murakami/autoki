import type { Locale } from "@/lib/i18n/messages";
import { blogPostPath } from "@/lib/i18n/paths";
import { listPosts, type BlogPost } from "@/lib/blog/posts";

/** Fields the home diary card needs. The Markdown body stays on the article page. */
export type HomeBlogTeaser = {
  slug: string;
  title: string;
  date: string;
  description: string;
  tags: string[];
  href: string;
};

/**
 * Newest published diary post for the home card.
 *
 * Japanese and English home pages call this on the server. Korean has no
 * diary folder, so `/ko` gets null and the card stays off. The post is
 * never hard-coded.
 *
 * @param locale - URL language.
 * @returns The newest post, or null when that language has no diary.
 * @example
 * ```ts
 * latestHomePost("ja")?.href;
 * ```
 */
export function latestHomePost(locale: Locale): HomeBlogTeaser | null {
  // Korean UI has no diary. Do not invent a `/ko/blog` URL.
  if (locale === "ko") return null;
  return homeBlogTeaserFromPosts(locale, listPosts(locale));
}

/**
 * Turn a newest-first list into a home teaser.
 *
 * {@link latestHomePost} passes {@link listPosts}. Tests pass an empty list
 * without touching the diary folder.
 *
 * @param locale - `ja` or `en`. Korean never reaches this helper.
 * @param posts - Newest first.
 * @returns The first post, or null when the list is empty.
 */
export function homeBlogTeaserFromPosts(
  locale: Locale,
  posts: readonly Pick<BlogPost, "slug" | "title" | "date" | "description" | "tags">[],
): HomeBlogTeaser | null {
  const post = posts[0];
  if (!post) return null;
  return {
    slug: post.slug,
    title: post.title,
    date: post.date,
    description: post.description,
    tags: post.tags,
    href: blogPostPath(post.slug, locale),
  };
}
