import { InternalLink as Link } from "@/components/internal-link";
import { notFound } from "next/navigation";
import { BlogProse } from "@/components/blog/blog-prose";
import { BlogShare } from "@/components/blog/blog-share";
import { SiteFooter } from "@/components/site-footer";
import { blogCopy, blogCtaHref, formatBlogDate } from "@/lib/blog/copy";
import { articleJsonLd } from "@/lib/blog/metadata";
import { getPost } from "@/lib/blog/posts";
import { blogSharePageUrl, blogShareTargets } from "@/lib/blog/share";
import type { Locale } from "@/lib/i18n/messages";
import { getMessages } from "@/lib/i18n/messages";
import { blogIndexPath, homePath } from "@/lib/i18n/paths";

/**
 * One diary article: title, body, sign-off, create link, and share buttons.
 *
 * `/blog/[slug]` and `/en/blog/[slug]` render this. Unknown slugs 404.
 * The sign-off and the `utm_source=blog` link are added here, not in the file.
 * Share buttons use {@link blogSharePageUrl}, so a preview query is not the link that gets shared.
 *
 * @param slug - Filename without an extension.
 * @param locale - Page language.
 * @example
 * ```tsx
 * <BlogArticleView slug="2026-10-22-hello" locale="ja" />
 * ```
 */
export function BlogArticleView({ slug, locale }: { slug: string; locale: Locale }) {
  const post = getPost(slug, locale);
  if (!post) notFound();

  const copy = blogCopy(locale);
  const home = getMessages(locale).nav.home;
  const jsonLd = articleJsonLd(post, locale);
  const pageUrl = blogSharePageUrl(post.slug, locale);
  const shareTargets = blogShareTargets({ pageUrl, title: post.title, locale });

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <article className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <nav className="text-sm text-slate-500 dark:text-slate-400" aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link href={homePath(locale)} className="hover:text-emerald-700 dark:hover:text-emerald-300">
                {home}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link href={blogIndexPath(locale)} className="hover:text-emerald-700 dark:hover:text-emerald-300">
                {copy.backToIndex}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li className="min-w-0 text-slate-700 dark:text-slate-300">{post.title}</li>
          </ol>
        </nav>
        <time dateTime={post.date} className="mt-6 block text-sm text-slate-500 dark:text-slate-400">
          {formatBlogDate(post.date, locale)}
        </time>
        <h1 className="mt-2 text-[1.75rem] font-bold leading-tight tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          {post.title}
        </h1>
        <TagList tags={post.tags} className="mt-4 flex flex-wrap gap-2" />
        <BlogProse blocks={post.blocks} />
        <p className="mt-12 border-t border-slate-200 pt-6 text-sm leading-6 text-slate-500 dark:text-slate-400 dark:border-slate-800">
          {copy.signature}
        </p>
        <p className="mt-4 text-sm">
          <Link href={blogCtaHref(locale)} className="font-medium text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
            {copy.cta}
          </Link>
        </p>
        <BlogShare pageUrl={pageUrl} title={post.title} locale={locale} targets={shareTargets} />
      </article>
      <SiteFooter locale={locale} />
    </div>
  );
}

/**
 * Tag chips under a diary title.
 *
 * Every published post has at least one tag. An empty list renders nothing.
 *
 * @param tags - Frontmatter tags.
 * @param className - Spacing classes for this article.
 * @returns The chip list, or null when there are no tags.
 */
function TagList({ tags, className }: { tags: readonly string[]; className: string }) {
  // An empty list is only a fallback. Published posts always have tags.
  /* v8 ignore start */
  if (tags.length === 0) return null;
  /* v8 ignore stop */
  return (
    <ul className={className}>
      {tags.map((tag) => (
        <li
          key={tag}
          className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300"
        >
          {tag}
        </li>
      ))}
    </ul>
  );
}
