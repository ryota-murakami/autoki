import type { Metadata } from "next";
import { blogCopy } from "@/lib/blog/copy";
import { blogHreflang, getPost, listPosts, type BlogPost } from "@/lib/blog/posts";
import type { Locale } from "@/lib/i18n/messages";
import { absoluteUrl, blogFeedPath, blogIndexPath, blogPostPath } from "@/lib/i18n/paths";
import { ogImage } from "@/lib/seo";
import { EN_SITE_NAME, SITE_NAME, getSiteUrl } from "@/lib/site";

/**
 * Metadata for `/blog` or `/en/blog`.
 *
 * The HTML title stays short so the layout template can add the site name.
 * Open Graph uses the longer social title. The RSS alternate is the feed
 * for this language.
 *
 * @param locale - Index language.
 * @returns Next metadata for the index.
 * @example
 * ```ts
 * blogIndexMetadata("ja");
 * ```
 */
export function blogIndexMetadata(locale: Locale): Metadata {
  const copy = blogCopy(locale);
  const path = blogIndexPath(locale);
  const image = ogImage(locale);
  return {
    title: copy.indexTitle,
    description: copy.indexDescription,
    authors: [{ name: "Max" }],
    alternates: {
      canonical: path,
      languages: {
        ja: "/blog",
        en: "/en/blog",
        "x-default": "/blog",
      },
      types: {
        "application/rss+xml": blogFeedPath(locale),
      },
    },
    openGraph: {
      type: "website",
      locale: locale === "en" ? "en_US" : "ja_JP",
      alternateLocale: [locale === "en" ? "ja_JP" : "en_US"],
      url: path,
      siteName: locale === "en" ? EN_SITE_NAME : SITE_NAME,
      title: copy.indexSocialTitle,
      description: copy.indexDescription,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: copy.indexSocialTitle,
      description: copy.indexDescription,
      images: [image.url],
    },
  };
}

/**
 * Metadata for one article. Unknown slugs return `{}` so the page can 404.
 *
 * Open Graph type is `article`. hreflang comes from {@link blogHreflang},
 * which drops a translation that has no file.
 *
 * @param slug - Filename without an extension.
 * @param locale - Page language.
 * @returns Next metadata, or `{}` when the file is missing.
 * @example
 * ```ts
 * blogArticleMetadata("2026-10-22-hello", "en");
 * ```
 */
export function blogArticleMetadata(slug: string, locale: Locale): Metadata {
  const post = getPost(slug, locale);
  if (!post) return {};
  const path = blogPostPath(slug, locale);
  const image = ogImage(locale);
  const alternates = blogHreflang(slug, locale);
  return {
    title: post.title,
    description: post.description,
    authors: [{ name: "Max" }],
    keywords: post.tags,
    alternates: {
      canonical: alternates.canonical,
      languages: alternates.languages,
      types: {
        "application/rss+xml": blogFeedPath(locale),
      },
    },
    openGraph: {
      type: "article",
      locale: locale === "en" ? "en_US" : "ja_JP",
      alternateLocale: [locale === "en" ? "ja_JP" : "en_US"],
      url: path,
      siteName: locale === "en" ? EN_SITE_NAME : SITE_NAME,
      title: post.title,
      description: post.description,
      publishedTime: post.publishedAt,
      authors: ["Max"],
      tags: post.tags,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.description,
      images: [image.url],
    },
  };
}

/**
 * Schema.org Article for one diary post.
 *
 * Max is an AI, so `author` is an Organization named Max, not a Person.
 * {@link BlogArticleView} prints this in a JSON-LD script. `datePublished`
 * is the start of the frontmatter date in Japan.
 *
 * @param post - Parsed post.
 * @param locale - Page language. Selects the URL and the author description.
 * @returns A JSON-LD object whose `@type` is Article.
 * @example
 * ```ts
 * articleJsonLd(post, "ja")["@type"];
 * ```
 */
export function articleJsonLd(post: BlogPost, locale: Locale): Record<string, unknown> {
  const site = getSiteUrl();
  const url = absoluteUrl(site, blogPostPath(post.slug, locale));
  const copy = blogCopy(locale);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.description,
    datePublished: post.publishedAt,
    dateModified: post.publishedAt,
    inLanguage: locale,
    keywords: post.tags.join(", "),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    url,
    author: {
      "@type": "Organization",
      name: "Max",
      description: copy.authorDescription,
      url: absoluteUrl(site, blogIndexPath(locale)),
    },
    publisher: {
      "@type": "Organization",
      name: locale === "en" ? EN_SITE_NAME : "あうとき",
      url: site,
    },
  };
}

/**
 * Schema.org Blog for the index, with one BlogPosting per file.
 *
 * {@link BlogIndexView} embeds this. The author is the same Organization
 * as {@link articleJsonLd}.
 *
 * @param locale - Index language.
 * @returns A JSON-LD object whose `@type` is Blog.
 * @example
 * ```ts
 * blogIndexJsonLd("en")["@type"];
 * ```
 */
export function blogIndexJsonLd(locale: Locale): Record<string, unknown> {
  const site = getSiteUrl();
  const copy = blogCopy(locale);
  const posts = listPosts(locale);
  const url = absoluteUrl(site, blogIndexPath(locale));
  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: copy.blogName,
    description: copy.indexDescription,
    inLanguage: locale,
    url,
    author: {
      "@type": "Organization",
      name: "Max",
      description: copy.authorDescription,
      url,
    },
    blogPost: posts.map((post) => ({
      "@type": "BlogPosting",
      headline: post.title,
      description: post.description,
      datePublished: post.publishedAt,
      inLanguage: locale,
      url: absoluteUrl(site, blogPostPath(post.slug, locale)),
    })),
  };
}
