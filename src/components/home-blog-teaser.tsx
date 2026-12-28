"use client";

import { ArrowRight } from "lucide-react";
import { InternalLink as Link } from "@/components/internal-link";
import { formatBlogDate } from "@/lib/blog/copy";
import type { HomeBlogPattern, HomeBlogTeaser } from "@/lib/blog/home-latest";
import type { Locale } from "@/lib/i18n/messages";

type HomeBlogCopy = {
  read: string;
  diary: string;
};

/**
 * Labels for the home diary teaser.
 *
 * {@link HomeBlogTeaserView} calls this. Korean never renders the teaser.
 *
 * @param locale - UI language.
 * @returns Link labels in that language.
 */
function homeBlogCopy(locale: Locale): HomeBlogCopy {
  if (locale === "en") {
    return { read: "Read today's post", diary: "Today's diary" };
  }
  return { read: "記事を読む", diary: "今日の日記" };
}

/**
 * One latest-diary layout on the home page.
 *
 * {@link HomePage} renders this only when `?blogPattern=` is `a`, `b`, or `c`
 * and the language has a published post. The create button stays the primary
 * action: none of these layouts use a filled emerald button.
 *
 * @param pattern - Which comparison layout to paint.
 * @param post - Newest post for this language.
 * @param locale - Date format and labels.
 * @example
 * ```tsx
 * <HomeBlogTeaserView pattern="a" post={post} locale="ja" />
 * ```
 */
export function HomeBlogTeaserView({
  pattern,
  post,
  locale,
}: {
  pattern: HomeBlogPattern;
  post: HomeBlogTeaser;
  locale: Locale;
}) {
  const copy = homeBlogCopy(locale);
  const dateLabel = formatBlogDate(post.date, locale);
  const linkClass =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2";

  switch (pattern) {
    case "a":
      // Quiet line under the chips. Title is the only extra fact.
      return (
        <p className="mt-4 text-center sm:mt-6" data-home-blog-pattern="a">
          <Link
            href={post.href}
            className={`inline-flex min-h-11 max-w-full flex-col items-center justify-center gap-1 px-2 text-sm text-slate-600 hover:text-emerald-700 sm:flex-row sm:gap-x-2 dark:text-slate-300 dark:hover:text-emerald-300 ${linkClass}`}
          >
            <time dateTime={post.date} className="shrink-0 text-slate-500 dark:text-slate-400">
              {dateLabel}
            </time>
            <span aria-hidden="true" className="hidden text-slate-400 sm:inline dark:text-slate-500">
              ·
            </span>
            <span className="max-w-full text-center font-medium underline decoration-slate-300 underline-offset-4 dark:decoration-slate-600">
              {post.title}
            </span>
          </Link>
        </p>
      );
    case "b":
      // Diary card between the hero and the feature grid.
      return (
        <section
          className="mx-auto max-w-6xl px-4 pb-4 sm:px-6"
          data-home-blog-pattern="b"
          aria-labelledby="home-blog-title-b"
        >
          <Link
            href={post.href}
            className={`mx-auto flex min-h-11 max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white p-4 text-left no-underline shadow-sm hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-emerald-800 sm:p-6 ${linkClass}`}
          >
            <time dateTime={post.date} className="text-sm text-slate-500 dark:text-slate-400">
              {dateLabel}
            </time>
            <h2
              id="home-blog-title-b"
              className="mt-2 text-xl font-semibold leading-snug tracking-tight text-slate-900 dark:text-white"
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
            <span className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-300">
              {copy.read}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </span>
          </Link>
        </section>
      );
    case "c":
      // Date-forward band after the product story, before the footer.
      return (
        <section
          className="border-y border-emerald-100 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30"
          data-home-blog-pattern="c"
          aria-labelledby="home-blog-title-c"
        >
          <Link
            href={post.href}
            className={`mx-auto flex min-h-11 max-w-6xl flex-col gap-4 px-4 py-10 no-underline sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:py-12 ${linkClass}`}
          >
            <span className="min-w-0">
              <time
                dateTime={post.date}
                className="block text-3xl font-bold tracking-tight text-emerald-800 dark:text-emerald-200 sm:text-4xl"
              >
                {dateLabel}
              </time>
              <h2
                id="home-blog-title-c"
                className="mt-3 text-xl font-semibold leading-snug tracking-tight text-slate-900 dark:text-white sm:text-2xl"
              >
                {post.title}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-950 dark:text-emerald-50">
                {post.description}
              </p>
            </span>
            <span className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-emerald-800 dark:text-emerald-200">
              {copy.diary}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </span>
          </Link>
        </section>
      );
    default: {
      const exhaustive: never = pattern;
      return exhaustive;
    }
  }
}
