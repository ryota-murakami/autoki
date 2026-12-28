"use client";

import { ArrowRight } from "lucide-react";
import { InternalLink as Link } from "@/components/internal-link";
import { formatBlogDate } from "@/lib/blog/copy";
import type { HomeBlogTeaser } from "@/lib/blog/home-latest";
import type { Locale } from "@/lib/i18n/messages";

/**
 * Read-link label for the home diary card.
 *
 * {@link HomeBlogTeaserView} calls this. Korean never renders the card.
 *
 * @param locale - UI language.
 * @returns The link label in that language.
 */
function homeBlogReadLabel(locale: Locale): string {
  switch (locale) {
    case "en":
      return "Read the latest post";
    case "ja":
    case "ko":
      // Korean never renders the card. Keep a label so the switch stays exhaustive.
      return "記事を読む";
    default: {
      const exhaustive: never = locale;
      return exhaustive;
    }
  }
}

/**
 * Latest diary card on the home page.
 *
 * {@link HomePage} renders this between the hero and the feature grid when
 * the language has a published post. The whole card is the link. The create
 * button stays the primary action, so this card does not use a filled
 * emerald button.
 *
 * @param post - Newest post for this language.
 * @param locale - Date format and labels.
 * @example
 * ```tsx
 * <HomeBlogTeaserView post={post} locale="ja" />
 * ```
 */
export function HomeBlogTeaserView({
  post,
  locale,
}: {
  post: HomeBlogTeaser;
  locale: Locale;
}) {
  const dateLabel = formatBlogDate(post.date, locale);

  return (
    <section
      className="mx-auto max-w-6xl px-4 pb-2 sm:px-6"
      data-home-blog-teaser=""
      aria-labelledby="home-blog-title"
    >
      <Link
        href={post.href}
        aria-labelledby="home-blog-title"
        className="group mx-auto flex min-h-11 max-w-3xl touch-manipulation flex-col rounded-2xl border border-slate-200 bg-white p-4 text-left no-underline shadow-sm transition-colors hover:border-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:border-slate-800 dark:bg-slate-950 dark:hover:border-emerald-800 sm:p-6"
      >
        <time dateTime={post.date} className="text-sm text-slate-500 dark:text-slate-400">
          {dateLabel}
        </time>
        <h2
          id="home-blog-title"
          className="mt-2 text-xl font-semibold leading-snug tracking-tight text-slate-900 group-hover:text-emerald-800 dark:text-white dark:group-hover:text-emerald-200"
        >
          {post.title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{post.description}</p>
        {post.tags.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <li
                key={tag}
                className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              >
                {tag}
              </li>
            ))}
          </ul>
        ) : null}
        <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-emerald-700 group-hover:text-emerald-800 dark:text-emerald-300 dark:group-hover:text-emerald-200">
          {homeBlogReadLabel(locale)}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </span>
      </Link>
    </section>
  );
}
