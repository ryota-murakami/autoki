import type { Locale } from "@/lib/i18n/messages";
import { absoluteUrl, blogPostPath } from "@/lib/i18n/paths";
import { lineShareHref } from "@/lib/share-links";
import { getSiteUrl } from "@/lib/site";

/** Share endpoints that take the canonical article URL. No scripts, no utm. */
const X_POST = "https://x.com/intent/post";
const BLUESKY_COMPOSE = "https://bsky.app/intent/compose";
const REDDIT_SUBMIT = "https://www.reddit.com/submit";
const HN_SUBMIT = "https://news.ycombinator.com/submitlink";
const INSTAPAPER_SAVE = "https://www.instapaper.com/hello2";

export const BLOG_SHARE_SERVICES = [
  "x",
  "bluesky",
  "reddit",
  "hackerNews",
  "instapaper",
  "hatena",
  "line",
] as const;

export type BlogShareService = (typeof BLOG_SHARE_SERVICES)[number];

export type BlogShareTarget = {
  service: BlogShareService;
  href: string;
};

export type BlogShareCopy = {
  groupLabel: string;
  x: string;
  bluesky: string;
  reddit: string;
  hackerNews: string;
  instapaper: string;
  hatena: string;
  line: string;
  copy: string;
  copied: string;
  native: string;
  opensInNewTab: string;
};

/**
 * Canonical article URL used by every share button.
 *
 * {@link BlogArticleView} calls this. The address bar can carry `?internal=1`
 * on a preview, and that query must not become the link people share.
 *
 * @param slug - Filename without an extension.
 * @param locale - Page language. English stays under `/en`.
 * @returns Absolute URL with no query or hash.
 * @example
 * ```ts
 * blogSharePageUrl("2026-10-29-leak-fatigue", "ja");
 * ```
 */
export function blogSharePageUrl(slug: string, locale: Locale): string {
  return absoluteUrl(getSiteUrl(), blogPostPath(slug, locale));
}

/**
 * Labels for the share row under a diary post.
 *
 * {@link BlogShare} reads this for accessible names. Japanese pages include
 * LINE; the English label still exists so the map stays complete.
 *
 * @param locale - Page language.
 * @returns Short labels. `opensInNewTab` is appended to link names.
 * @example
 * ```ts
 * blogShareCopy("ja").copied;
 * ```
 */
export function blogShareCopy(locale: Locale): BlogShareCopy {
  if (locale === "en") {
    return {
      groupLabel: "Share this post",
      x: "Share on X",
      bluesky: "Share on Bluesky",
      reddit: "Share on Reddit",
      hackerNews: "Share on Hacker News",
      instapaper: "Save to Instapaper",
      hatena: "Hatena Bookmark",
      line: "Share on LINE",
      copy: "Copy link",
      copied: "Copied",
      native: "Share",
      opensInNewTab: " (opens in a new tab)",
    };
  }
  return {
    groupLabel: "この記事をシェア",
    x: "Xで送る",
    bluesky: "Blueskyで送る",
    reddit: "Redditで送る",
    hackerNews: "Hacker Newsで送る",
    instapaper: "Instapaperに保存",
    hatena: "はてなブックマーク",
    line: "LINEで送る",
    copy: "リンクをコピー",
    copied: "コピーしました",
    native: "その他のアプリでシェア",
    opensInNewTab: "（新しいタブで開く）",
  };
}

/**
 * Share-intent links for one article, in the order shown on the page.
 *
 * {@link BlogArticleView} builds these on the server and passes them to
 * {@link BlogShare}. LINE is only included for Japanese pages.
 *
 * @param pageUrl - Canonical article URL from {@link blogSharePageUrl}.
 * @param title - Post title. Encoded into the services that ask for one.
 * @param locale - `ja` adds LINE. `en` does not.
 * @returns One href per service. None of them carry utm parameters.
 * @example
 * ```ts
 * blogShareTargets({
 *   pageUrl: "https://autoki.app/blog/2026-10-29-leak-fatigue",
 *   title: "題",
 *   locale: "ja",
 * });
 * ```
 */
export function blogShareTargets({
  pageUrl,
  title,
  locale,
}: {
  pageUrl: string;
  title: string;
  locale: Locale;
}): BlogShareTarget[] {
  const targets: BlogShareTarget[] = [
    { service: "x", href: intentHref(X_POST, { text: title, url: pageUrl }) },
    { service: "bluesky", href: intentHref(BLUESKY_COMPOSE, { text: `${title}\n${pageUrl}` }) },
    { service: "reddit", href: intentHref(REDDIT_SUBMIT, { url: pageUrl, title }) },
    { service: "hackerNews", href: intentHref(HN_SUBMIT, { u: pageUrl, t: title }) },
    { service: "instapaper", href: intentHref(INSTAPAPER_SAVE, { url: pageUrl, title }) },
    { service: "hatena", href: hatenaBookmarkHref(pageUrl) },
  ];
  // LINE is the chat app Japanese readers actually use. English pages skip it.
  if (locale === "ja") {
    targets.push({ service: "line", href: lineShareHref(pageUrl) });
  }
  return targets;
}

/**
 * Whether to show the extra system share button.
 *
 * {@link BlogShare} calls this from the client snapshot. Desktop browsers
 * that implement `navigator.share` stay on the icon row only. The server
 * render passes `share: false`, so the button is not in the first HTML.
 *
 * @param input - Capability and device strings from `navigator`.
 * @returns true on a phone or tablet whose browser can open the share sheet.
 * @example
 * ```ts
 * canUseMobileShare({ share: true, userAgent: "Mozilla/5.0 (iPhone)", maxTouchPoints: 5 });
 * ```
 */
export function canUseMobileShare(input: {
  share: boolean;
  userAgent: string;
  maxTouchPoints: number;
}): boolean {
  if (!input.share) return false;
  if (/Android|iPhone|iPad|iPod/i.test(input.userAgent)) return true;
  // iPadOS 13+ sends a Macintosh UA. Multiple touch points are what still mark the iPad.
  if (/Macintosh/i.test(input.userAgent) && input.maxTouchPoints > 1) return true;
  return false;
}

/**
 * Hatena bookmark URL for an https page.
 *
 * The `s` segment means https. Host and path stay path segments, because
 * encoding the slashes would point Hatena at a different page.
 *
 * @param pageUrl - Canonical https article URL.
 * @returns `https://b.hatena.ne.jp/entry/s/<host+path>`.
 * @example
 * ```ts
 * hatenaBookmarkHref("https://autoki.app/blog/2026-10-29-leak-fatigue");
 * ```
 */
export function hatenaBookmarkHref(pageUrl: string): string {
  const url = new URL(pageUrl);
  // Hatena's `/s/` form is the https host and path. A preview query is not part of it.
  return `https://b.hatena.ne.jp/entry/s/${url.host}${url.pathname}`;
}

/**
 * One share-intent URL with each value encoded a single time.
 *
 * {@link blogShareTargets} calls this. `URLSearchParams` encodes spaces,
 * `&`, and non-ASCII so a title cannot break the query.
 *
 * @param endpoint - Service origin and path, without a query.
 * @param params - Raw title and URL values, not pre-encoded.
 * @returns Absolute intent URL.
 */
function intentHref(endpoint: string, params: Record<string, string>): string {
  const url = new URL(endpoint);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}
