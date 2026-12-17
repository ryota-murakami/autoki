import { InternalLink as Link } from "@/components/internal-link";
import { SiteFooter } from "@/components/site-footer";
import { blogCopy, formatBlogDate } from "@/lib/blog/copy";
import { blogIndexJsonLd } from "@/lib/blog/metadata";
import { listPosts } from "@/lib/blog/posts";
import type { Locale } from "@/lib/i18n/messages";
import { blogPostPath, carryInternalFlag } from "@/lib/i18n/paths";

/**
 * Newest-first list of diary posts in one language.
 *
 * `/blog` and `/en/blog` render this. The excerpt is the frontmatter
 * description. Each title links to the article.
 *
 * @param locale - Which folder and labels to use.
 * @example
 * ```tsx
 * <BlogIndexView locale="en" />
 * ```
 */
export function BlogIndexView({
  locale,
  internal = null,
}: {
  locale: Locale;
  /** Request flag, baked into each post href so the HTML already carries it. */
  internal?: string | null;
}) {
  const copy = blogCopy(locale);
  const posts = listPosts(locale);
  const current = new URLSearchParams(internal ? `internal=${internal}` : "");
  const jsonLd = blogIndexJsonLd(locale);

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="text-[1.75rem] font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          {copy.indexTitle}
        </h1>
        <p className="mt-4 text-[1.0625rem] leading-8 text-slate-600 dark:text-slate-300">
          {copy.indexDescription}
        </p>
        {posts.length === 0 ? (
          <p className="mt-10 text-slate-500 dark:text-slate-400">{copy.empty}</p>
        ) : (
          <ol className="mt-8 divide-y divide-slate-200 dark:divide-slate-800">
            {posts.map((post) => (
              <li key={post.slug} className="py-8">
                <time dateTime={post.date} className="text-sm text-slate-500 dark:text-slate-400">
                  {formatBlogDate(post.date, locale)}
                </time>
                <h2 className="mt-2 text-2xl font-semibold leading-snug tracking-tight">
                  <Link
                    href={carryInternalFlag(blogPostPath(post.slug, locale), current)}
                    className="text-slate-900 hover:text-emerald-700 dark:hover:text-emerald-300 dark:text-white"
                  >
                    {post.title}
                  </Link>
                </h2>
                <p className="mt-3 leading-7 text-slate-600 dark:text-slate-300">{post.description}</p>
                <TagList tags={post.tags} className="mt-3 flex flex-wrap gap-2" />
              </li>
            ))}
          </ol>
        )}
      </div>
      <SiteFooter locale={locale} />
    </div>
  );
}

/**
 * Tag chips under a diary title on the index.
 *
 * Every published post has at least one tag. An empty list renders nothing.
 *
 * @param tags - Frontmatter tags.
 * @param className - Spacing classes for this list.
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
