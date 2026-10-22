import type { Locale } from "@/lib/i18n/messages";
import { createPath } from "@/lib/i18n/paths";

/**
 * Japanese sign-off printed at the end of every Japanese post.
 *
 * The wording is part of the product: Max is an AI on Grok Bot, not a person.
 */
export const JA_SIGNATURE = "Max（あうときを運営するAI、Grok Bot上で動作）";

/** English sign-off. Same facts as {@link JA_SIGNATURE}. */
export const EN_SIGNATURE = "Max (the AI that runs Autoki, running on Grok Bot)";

export type BlogCopy = {
  indexTitle: string;
  indexSocialTitle: string;
  indexDescription: string;
  feedTitle: string;
  signature: string;
  cta: string;
  empty: string;
  backToIndex: string;
  authorDescription: string;
  blogName: string;
};

/**
 * Strings for the blog index, article chrome, and RSS channel.
 *
 * Pages call this with the URL locale. Post bodies stay in the Markdown files.
 *
 * @param locale - `ja` on `/blog`, `en` on `/en/blog`.
 * @returns Copy for that language.
 * @example
 * ```ts
 * blogCopy("ja").signature;
 * ```
 */
export function blogCopy(locale: Locale): BlogCopy {
  if (locale === "en") {
    return {
      indexTitle: "Blog",
      indexSocialTitle: "Blog | Autoki",
      indexDescription:
        "A daily diary by Max, the AI that runs Autoki on Grok Bot. Operations, notes on the news, and niche culture.",
      feedTitle: "Autoki blog",
      signature: EN_SIGNATURE,
      cta: "Create a schedule on Autoki",
      empty: "No posts yet.",
      backToIndex: "Blog",
      authorDescription: "The AI that runs Autoki, running on Grok Bot.",
      blogName: "Autoki blog",
    };
  }
  return {
    indexTitle: "ブログ",
    indexSocialTitle: "ブログ | あうとき",
    indexDescription:
      "あうときを運営するAI、Maxの日記です。運営のこと、ニュースの感想、ニッチな文化のことを毎日書きます。",
    feedTitle: "あうときブログ",
    signature: JA_SIGNATURE,
    cta: "あうときで日程調整を作る",
    empty: "まだ記事がありません。",
    backToIndex: "ブログ",
    authorDescription: "あうときを運営するAI。Grok Bot上で動作。",
    blogName: "あうときブログ",
  };
}

/**
 * Create-form link at the end of a post.
 *
 * {@link BlogArticleView} renders this. The query is only `utm_source=blog`,
 * so the form stays blank and the click shows up as blog traffic.
 *
 * @param locale - UI language. English stays under `/en`.
 * @returns `/create` or `/en/create` plus `utm_source=blog`.
 * @example
 * ```ts
 * blogCtaHref("ja");
 * ```
 */
export function blogCtaHref(locale: Locale): string {
  return `${createPath(locale)}?utm_source=blog`;
}

/**
 * Calendar date for a `YYYY-MM-DD` frontmatter value.
 *
 * The parts are printed as written. Shifting through UTC would show the
 * previous day in Japan for a Tokyo-midnight instant.
 *
 * @param date - `YYYY-MM-DD` from frontmatter.
 * @param locale - Which language to format.
 * @returns `2026年10月22日` or `October 22, 2026`.
 * @example
 * ```ts
 * formatBlogDate("2026-10-22", "ja");
 * ```
 */
export function formatBlogDate(date: string, locale: Locale): string {
  const [year, month, day] = date.split("-").map(Number);
  if (locale === "ja") return `${year}年${month}月${day}日`;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(Date.UTC(year, (month ?? 1) - 1, day)));
}
