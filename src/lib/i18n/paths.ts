import { ALTERNATIVES, getAlternativeBySlug } from "@/lib/alternatives/meta";
import type { Locale } from "@/lib/i18n/messages";
import { getOccasionBySlug, OCCASIONS } from "@/lib/occasions/meta";
import { getPair, PAIRS } from "@/lib/time-diff/pairs";

/** One diary file the language switcher can land on. No body, so the header can carry the list. */
export type BlogSwitchPost = {
  slug: string;
  date: string;
  locale: Locale;
};

export type LocaleSwitchOptions = {
  /** Diary files in both languages. Omit to keep the same slug. */
  blogPosts?: readonly BlogSwitchPost[];
};

/**
 * Map a public pathname to the same screen in Japanese or English.
 *
 * Japanese stays on the unprefixed URLs (`/`, `/jisa/...`). English lives
 * under `/en`, with time-difference pages at `/en/time-difference/...`
 * because that is the query people search for. Korean lives under `/ko`
 * for the scheduler and for use-case guides that have a Korean article.
 * A guide, city pair, diary post, comparison, or the meeting calculator with no Korean
 * document opens `/ko`. The header omits 한국어 there. The sitemap and
 * hreflang tags call this too, so the pairs cannot drift.
 *
 * @param pathname - Path only, with or without a query string.
 * @param locale - Locale the visitor should land in.
 * @param options - Diary list for a blog post that does not share a slug.
 * @returns The path for that locale, still without a query string.
 * @example
 * ```ts
 * pathForLocale("/jisa/tokyo-new-york", "en");
 * ```
 */
export function pathForLocale(
  pathname: string,
  locale: Locale,
  options?: LocaleSwitchOptions,
): string {
  const route = parseRoute(normalizePathname(pathname));
  return formatRoute(route, locale, options);
}

/**
 * Locale implied by the URL. Anything outside `/en` and `/ko` stays Japanese.
 *
 * An unprefixed path is explicit Japanese, not an unspecified locale.
 * Layouts and the suggestion banner use this. Accept-Language is never
 * consulted here — crawlers must be able to fetch each language.
 *
 * @param pathname - Path from the request or `usePathname()`.
 * @returns `en` for `/en`, `ko` for `/ko`, otherwise `ja`.
 * @example
 * ```ts
 * localeFromPathname("/ko/create");
 * ```
 */
export function localeFromPathname(pathname: string): Locale {
  const path = normalizePathname(pathname);
  if (path === "/ko" || path.startsWith("/ko/")) return "ko";
  if (path === "/en" || path.startsWith("/en/")) return "en";
  return "ja";
}

/**
 * Language-switcher href, keeping `?key=` and create-prefill queries.
 *
 * @param pathname - Current path.
 * @param search - Raw query without a leading `?`, or with one.
 * @param locale - Locale to open.
 * @param options - Diary list. A post with no counterpart opens the index.
 * @returns Path plus the original query when there is one.
 * @example
 * ```ts
 * switchLocaleHref("/e/abc/results", "key=secret", "en");
 * ```
 */
export function switchLocaleHref(
  pathname: string,
  search: string,
  locale: Locale,
  options?: LocaleSwitchOptions,
): string {
  return withSearch(pathForLocale(pathname, locale, options), search);
}

/**
 * English URL for the dismissible suggestion banner.
 *
 * The banner calls this on Japanese pages. A real translation keeps the
 * query (`ref`, `key`, create prefill). A page with no English document
 * — a Japanese-only use case, an unknown path, a city slug outside the
 * catalog, or a diary post missing from `englishBlogSlugs` — goes to `/en`
 * so the link cannot 404. This does not redirect; it only builds an href.
 *
 * @param pathname - Current Japanese path.
 * @param search - Raw query with or without `?`.
 * @param options.englishBlogSlugs - Slugs that exist under `content/blog/en`. Omit to assume the paired slug exists.
 * @returns An English path, plus the original query when there is one.
 * @example
 * ```ts
 * englishSuggestionHref("/jisa/tokyo-new-york", "ref=producthunt");
 * ```
 */
export function englishSuggestionHref(
  pathname: string,
  search = "",
  options?: { englishBlogSlugs?: readonly string[] },
): string {
  const path = normalizePathname(pathname);
  const route = parseRoute(path);
  let target = "/en";

  if (route.kind === "time-pair") {
    // Unknown slugs 404 in both languages (`dynamicParams = false`).
    target = getPair(route.slug) ? pathForLocale(path, "en") : "/en";
  } else if (route.kind === "use-case") {
    // hreflang already drops a use case that has no English page.
    target = hreflangAlternates(path).languages.en ?? "/en";
  } else if (route.kind === "compare") {
    // Same rule as use cases: 調整さん has no English article, so the banner goes home.
    target = hreflangAlternates(path).languages.en ?? "/en";
  } else if (route.kind === "blog-post" && route.slug !== "feed.xml") {
    const slugs = options?.englishBlogSlugs;
    // No list: keep the paired URL. A list that lacks the slug must not 404.
    target = slugs && !slugs.includes(route.slug) ? "/en" : pathForLocale(path, "en");
  } else if (route.kind !== "raw") {
    target = pathForLocale(path, "en");
  }

  return withSearch(target, search);
}

/**
 * Korean URL for the dismissible suggestion banner.
 *
 * The banner calls this on Japanese marketing pages when the browser's
 * first language is Korean. A scheduler page keeps the query. A guide,
 * diary post, or unknown path opens `/ko`, because those documents are
 * not translated. This does not redirect; it only builds an href.
 *
 * @param pathname - Current Japanese path.
 * @param search - Raw query with or without `?`.
 * @returns A Korean path, plus the original query when there is one.
 * @example
 * ```ts
 * koreanSuggestionHref("/", "ref=bing");
 * ```
 */
export function koreanSuggestionHref(pathname: string, search = ""): string {
  const path = normalizePathname(pathname);
  const route = parseRoute(path);
  // A guide, diary post, or the calculator with no Korean article opens the Korean home.
  // The English planner is not a Korean page, so this never points hreflang=ko at it.
  const target = hasKoreanDocument(route) ? pathForLocale(path, "ko") : "/ko";
  return withSearch(target, search);
}

/**
 * Whether the Japanese page should offer the English-version banner.
 *
 * {@link LocaleSuggestion} calls this. Marketing pages (home, use cases,
 * time-difference, blog) keep the hint. Create and event pages do not:
 * a respondent who opened a friend's link should not see a language promo.
 *
 * @param pathname - Current path, with or without a query string.
 * @returns True only for the marketing routes.
 * @example
 * ```ts
 * showsEnglishSuggestion("/e/abc");
 * ```
 */
export function showsEnglishSuggestion(pathname: string): boolean {
  const route = parseRoute(normalizePathname(pathname));
  return (
    route.kind === "home" ||
    route.kind === "time-index" ||
    route.kind === "planner" ||
    route.kind === "time-pair" ||
    route.kind === "use-index" ||
    route.kind === "use-case" ||
    route.kind === "blog-index" ||
    route.kind === "blog-post"
  );
}

function withSearch(path: string, search: string): string {
  const query = search.replace(/^\?/, "");
  if (!query) return path;
  return `${path}?${query}`;
}

/**
 * Prefix an API path such as `/e/:id/created?key=` when the UI is English.
 *
 * The create API always returns unprefixed paths. The English create page
 * calls this before `router.replace` so the share link opens in English.
 *
 * @param path - Relative path from the API, query allowed.
 * @param locale - UI locale.
 * @returns The same resource in that locale.
 * @example
 * ```ts
 * localizeReturnedPath("/e/abc/created?key=k", "en");
 * ```
 */
export function localizeReturnedPath(path: string, locale: Locale): string {
  const [pathname, query] = path.split("?");
  const localized = pathForLocale(pathname || "/", locale);
  return query ? `${localized}?${query}` : localized;
}

/**
 * True on the invitee answer screen, including the demo.
 *
 * {@link SiteHeader} uses this to quiet the create button while someone is
 * answering. Organizer screens (`/results`, `/created`, `/edit`) stay loud.
 *
 * @param pathname - Current path, without a query.
 * @returns Whether the header create control should step back.
 * @example
 * ```ts
 * isInviteeAnswerPath("/ko/e/abc");
 * ```
 */
export function isInviteeAnswerPath(pathname: string): boolean {
  if (/^\/(?:(?:en|ko)\/)?demo\/?$/.test(pathname)) return true;
  return /^\/(?:(?:en|ko)\/)?e\/[^/]+\/?$/.test(pathname);
}

/**
 * True on the organizer results screen.
 *
 * {@link SiteHeader} uses this so the create button stays an outline while
 * “confirm this time” is the green action. Answer pages use
 * {@link isInviteeAnswerPath} for the same reason.
 *
 * @param pathname - Current path, without a query.
 * @returns Whether this is `/e/:id/results` in any locale.
 * @example
 * ```ts
 * isOrganizerResultsPath("/e/abc/results");
 * ```
 */
export function isOrganizerResultsPath(pathname: string): boolean {
  return /^\/(?:(?:en|ko)\/)?e\/[^/]+\/results\/?$/.test(pathname);
}

/**
 * Mark a Korean link whose page exists only in English.
 *
 * {@link SiteFooter}, {@link SiteHeader}, and {@link OccasionIndexView} call this. Korean has no
 * time-difference, blog, or planner pages, so those links stay
 * on `/en`. The suffix tells the reader the next page is English.
 *
 * @param locale - Screen language. Only `ko` is marked.
 * @param label - Visible link text.
 * @returns The label, with ` (English)` on Korean screens.
 * @example
 * ```ts
 * withEnglishMark("ko", "시차");
 * ```
 */
export function withEnglishMark(locale: Locale, label: string): string {
  if (locale !== "ko") return label;
  if (label.endsWith("(English)")) return label;
  return `${label} (English)`;
}

/**
 * Copy `internal` onto a path the app is about to open.
 *
 * The create and edit forms call this before `router.replace`. {@link InternalLink}
 * calls it for ordinary navigation. The proxy sets the internal cookie only
 * when the next request still has the flag. Dropping it made the post-create
 * page view look like a public visit.
 *
 * @param path - Destination, query allowed.
 * @param current - The page query (`window.location.search` or a test string).
 * @returns The destination, with `internal` added when the current page had it.
 * @example
 * ```ts
 * carryInternalFlag("/e/abc/created?key=k", new URLSearchParams("internal=1"));
 * ```
 */
export function carryInternalFlag(path: string, current: URLSearchParams): string {
  const value = current.get("internal");
  // Absent flag stays absent. `0` is kept so a cleared browser is not re-marked.
  if (value !== "1" && value !== "0") return path;
  const hashAt = path.indexOf("#");
  const hash = hashAt >= 0 ? path.slice(hashAt) : "";
  const beforeHash = hashAt >= 0 ? path.slice(0, hashAt) : path;
  const queryAt = beforeHash.indexOf("?");
  const pathname = queryAt >= 0 ? beforeHash.slice(0, queryAt) : beforeHash;
  const next = new URLSearchParams(queryAt >= 0 ? beforeHash.slice(queryAt + 1) : "");
  if (!next.has("internal")) next.set("internal", value);
  // The flag was just written, so the query string is never empty.
  return `${pathname}?${next.toString()}${hash}`;
}

/**
 * Locale-correct created-page path that still excludes an internal visit.
 *
 * {@link createdRedirectFromPage} calls this after the URL has picked the locale.
 *
 * @param path - API path such as `/e/:id/created?key=`.
 * @param locale - Locale of the page that submitted. English is prefixed with `/en`.
 * @param currentSearch - Current page query, with or without `?`.
 * @returns The path passed to `router.replace`.
 * @example
 * ```ts
 * createdRedirectPath("/e/abc/created?key=k", "en", "internal=1");
 * ```
 */
export function createdRedirectPath(
  path: string,
  locale: Locale,
  currentSearch: string,
): string {
  const current = new URLSearchParams(currentSearch.replace(/^\?/, ""));
  return carryInternalFlag(localizeReturnedPath(path, locale), current);
}

/**
 * Created-page path for the URL that just submitted.
 *
 * {@link CreateEventForm} calls this for both create and edit saves.
 * The create API returns an unprefixed path. A stored locale is not an
 * argument: a previous `/ko` visit must not send `/create` to `/ko/e/.../created`.
 *
 * @param path - API path such as `/e/:id/created?key=`.
 * @param pagePathname - `window.location.pathname` of the form that submitted.
 * @param currentSearch - Current page query, with or without `?`.
 * @returns The path passed to `router.replace`.
 * @example
 * ```ts
 * createdRedirectFromPage("/e/abc/created?key=k", "/create", "");
 * ```
 */
export function createdRedirectFromPage(
  path: string,
  pagePathname: string,
  currentSearch: string,
): string {
  // The address bar is the locale. A cookie or the layout prop is not consulted.
  return createdRedirectPath(path, localeFromPathname(pagePathname), currentSearch);
}

/** Home URL for a locale. @example homePath("en") */
export function homePath(locale: Locale): string {
  return pathForLocale("/", locale);
}

/**
 * Blog index for a locale.
 *
 * Korean has no diary. A link from the Korean UI opens the English index.
 * The language switcher does not use this for `/ko`; it opens the Korean home.
 *
 * @example blogIndexPath("en")
 */
export function blogIndexPath(locale: Locale): string {
  return locale === "ja" ? "/blog" : "/en/blog";
}

/**
 * One diary post. The slug is the filename without an extension.
 *
 * @param slug - `2026-10-22-hello`.
 * @param locale - URL family.
 * @returns `/blog/...` or `/en/blog/...`.
 * @example
 * ```ts
 * blogPostPath("2026-10-22-hello", "en");
 * ```
 */
export function blogPostPath(slug: string, locale: Locale): string {
  return `${blogIndexPath(locale)}/${slug}`;
}

/** RSS URL for a locale. @example blogFeedPath("ja") */
export function blogFeedPath(locale: Locale): string {
  return `${blogIndexPath(locale)}/feed.xml`;
}

/**
 * Language-switcher path for one diary URL.
 *
 * {@link switchLocaleHref} calls this. The same slug wins when that file
 * exists, because those two files are one article. Otherwise a single
 * same-day article in the other language is the landing page. Zero or
 * several same-day articles open the index, so the toggle cannot 404 and
 * cannot guess between two topics. hreflang stays on the same slug only.
 * Different topics are not translations.
 *
 * @param slug - Filename without an extension, or `feed.xml`.
 * @param locale - Language the visitor is opening.
 * @param posts - Both languages. Omit to keep the paired slug.
 * @returns A blog post path or the index.
 * @example
 * ```ts
 * blogSwitchPath("2026-11-14-indexnow", "en", posts);
 * ```
 */
export function blogSwitchPath(
  slug: string,
  locale: Locale,
  posts?: readonly BlogSwitchPost[],
): string {
  if (slug === "feed.xml") return blogFeedPath(locale);
  // Callers without the diary list keep the historical paired URL.
  if (!posts) return blogPostPath(slug, locale);
  const sameSlug = posts.some((post) => post.locale === locale && post.slug === slug);
  if (sameSlug) return blogPostPath(slug, locale);
  const source = posts.find((post) => post.slug === slug);
  if (source) {
    const sameDay = posts.filter((post) => post.locale === locale && post.date === source.date);
    // One article that day is the counterpart. Two would be a guess.
    if (sameDay.length === 1 && sameDay[0]) return blogPostPath(sameDay[0].slug, locale);
  }
  return blogIndexPath(locale);
}

/** Create-form URL for a locale. @example createPath("en") */
export function createPath(locale: Locale): string {
  return pathForLocale("/create", locale);
}

/**
 * Answer-screen demo for a locale.
 *
 * The home page links here. Japanese stays unprefixed at `/demo`.
 *
 * @param locale - Which demo URL to build.
 * @returns `/demo` or `/en/demo`.
 * @example
 * ```ts
 * demoPath("en");
 * ```
 */
export function demoPath(locale: Locale): string {
  return pathForLocale("/demo", locale);
}

/**
 * Time-difference index for a locale.
 *
 * Korean has no city-pair pages. Header and footer links open the English index.
 *
 * @example timeDiffIndexPath("en")
 */
export function timeDiffIndexPath(locale: Locale): string {
  return locale === "ja" ? "/jisa" : "/en/time-difference";
}

/**
 * Multi-city meeting planner.
 *
 * Japanese stays under `/jisa`. English is `/en/meeting-planner` because
 * that is the phrase the page is written to rank for, not a city-pair slug.
 *
 * @param locale - Which planner URL to build.
 * @returns `/jisa/keisan` or `/en/meeting-planner`.
 * @example
 * ```ts
 * meetingPlannerPath("en");
 * ```
 */
export function meetingPlannerPath(locale: Locale): string {
  // Korean has no calculator page. Callers that ask for `ko` still get the English tool.
  return locale === "ja" ? "/jisa/keisan" : "/en/meeting-planner";
}

/**
 * Index of use-case landing pages.
 *
 * Japanese stays unprefixed at `/tsukaikata`. English is `/en/use-cases`
 * and Korean is `/ko/use-cases`, the phrases those pages are written for.
 *
 * @param locale - Which index URL to build.
 * @returns The index path.
 * @example
 * ```ts
 * occasionIndexPath("ko");
 * ```
 */
export function occasionIndexPath(locale: Locale): string {
  if (locale === "en") return "/en/use-cases";
  if (locale === "ko") return "/ko/use-cases";
  return "/tsukaikata";
}

/**
 * One use-case article. The slug is the one for `locale`, not the other language.
 *
 * @param slug - `bonenkai`, `holiday-party`, or `songnyeonhoe`, matching the page being linked.
 * @param locale - URL family.
 * @returns `/tsukaikata/...`, `/en/use-cases/...`, or `/ko/use-cases/...`.
 * @example
 * ```ts
 * occasionPath("songnyeonhoe", "ko");
 * ```
 */
export function occasionPath(slug: string, locale: Locale): string {
  if (locale === "en") return `/en/use-cases/${slug}`;
  if (locale === "ko") return `/ko/use-cases/${slug}`;
  return `/tsukaikata/${slug}`;
}

/**
 * Index of tool comparisons.
 *
 * Japanese stays unprefixed at `/hikaku`. English is `/en/alternatives`
 * and Korean is `/ko/alternatives`, the phrases those pages are written for.
 *
 * @param locale - Which index URL to build.
 * @returns The index path.
 * @example
 * ```ts
 * alternativeIndexPath("en");
 * ```
 */
export function alternativeIndexPath(locale: Locale): string {
  if (locale === "en") return "/en/alternatives";
  if (locale === "ko") return "/ko/alternatives";
  return "/hikaku";
}

/**
 * One comparison article. The slug is the one for `locale`.
 *
 * @param slug - `chouseisan` or `doodle`, matching the page being linked.
 * @param locale - URL family.
 * @returns `/hikaku/...`, `/en/alternatives/...`, or `/ko/alternatives/...`.
 * @example
 * ```ts
 * alternativePath("doodle", "en");
 * ```
 */
export function alternativePath(slug: string, locale: Locale): string {
  if (locale === "en") return `/en/alternatives/${slug}`;
  if (locale === "ko") return `/ko/alternatives/${slug}`;
  return `/hikaku/${slug}`;
}

/**
 * Create form with a use-case template filled in.
 *
 * Landing CTAs call this. The create page reads `template` and leaves a
 * normal visit to `/create` untouched.
 *
 * @param locale - UI language.
 * @param templateId - Catalog id such as `bonenkai`.
 * @returns Create path plus the query.
 * @example
 * ```ts
 * createTemplatePath("ja", "bonenkai");
 * ```
 */
export function createTemplatePath(locale: Locale, templateId: string): string {
  return `${createPath(locale)}?template=${encodeURIComponent(templateId)}`;
}

/**
 * One city-pair article.
 *
 * @param slug - Catalog slug such as `tokyo-new-york`.
 * @param locale - Which URL family to use.
 * @returns `/jisa/...` or `/en/time-difference/...`.
 * @example
 * ```ts
 * timeDiffPairPath("london-singapore", "en");
 * ```
 */
export function timeDiffPairPath(slug: string, locale: Locale): string {
  return locale === "ja" ? `/jisa/${slug}` : `/en/time-difference/${slug}`;
}

/**
 * Event share, results, or created URL.
 *
 * @param id - Event id.
 * @param locale - UI locale. English links are what the English UI copies.
 * @param tail - `""`, `/results`, `/created`, or `/edit`.
 * @returns Locale-specific event path without a query.
 * @example
 * ```ts
 * eventPath("abc", "en", "/results");
 * ```
 */
export function eventPath(
  id: string,
  locale: Locale,
  tail: "" | "/results" | "/created" | "/edit" = "",
): string {
  return pathForLocale(`/e/${id}${tail}`, locale);
}

export type HreflangAlternates = {
  canonical: string;
  languages: {
    ja?: string;
    en?: string;
    ko?: string;
    "x-default": string;
  };
};

/**
 * Canonical plus ja / en / ko / x-default for one public page.
 *
 * `ko` is omitted when that screen has no Korean document, so a city pair
 * does not advertise `/ko`. `x-default` is the Japanese URL when one exists.
 * That is the unprefixed site, and we do not negotiate language, so
 * unmatched crawlers should keep the original. A Korean-only guide uses
 * its own URL as `x-default`.
 *
 * @param pathname - Either locale's path for the page.
 * @returns Relative alternates. Next resolves them with `metadataBase`.
 * @example
 * ```ts
 * hreflangAlternates("/en/time-difference/tokyo-new-york");
 * ```
 */
export function hreflangAlternates(pathname: string): HreflangAlternates {
  const path = normalizePathname(pathname);
  const occasion = occasionHreflang(path);
  // Unpaired use cases must not advertise a translation that 404s.
  if (occasion) return occasion;

  const comparison = comparisonHreflang(path);
  // 調整さん and Rallly are single-language. Do not point hreflang at the index.
  if (comparison) return comparison;

  const route = parseRoute(path);
  const ja = pathForLocale(path, "ja");
  const en = pathForLocale(path, "en");
  // Guides, diary, and city pairs stay ja/en unless a Korean document exists. The scheduler also has /ko.
  const ko = hasKoreanDocument(route) ? pathForLocale(path, "ko") : null;
  const current = localeFromPathname(path);
  const canonical = current === "en" ? en : current === "ko" ? (ko ?? path) : ja;
  return {
    canonical,
    languages: {
      ja,
      en,
      ...(ko ? { ko } : {}),
      "x-default": ja,
    },
  };
}

/**
 * Hreflang for one use-case article. Indexes fall through to the normal pair.
 *
 * A page lists only the languages that article exists in. 新年会 is `ja`
 * and `ko`. Friendsgiving stays English. 한일 모임 is Korean only, so
 * `x-default` is that Korean URL. Called from {@link hreflangAlternates}
 * before the generic path swap, which would otherwise point a missing
 * translation at the index.
 */
function occasionHreflang(path: string): HreflangAlternates | null {
  const jaMatch = /^\/tsukaikata\/([^/]+)$/.exec(path);
  const enMatch = /^\/en\/use-cases\/([^/]+)$/.exec(path);
  const koMatch = /^\/ko\/use-cases\/([^/]+)$/.exec(path);
  const match = jaMatch ?? enMatch ?? koMatch;
  if (!match) return null;

  const locale: Locale = jaMatch ? "ja" : enMatch ? "en" : "ko";
  // The slug group is present whenever the path matched.
  const slug = match[1]!;
  const occasion = getOccasionBySlug(slug, locale);
  const ja = occasion?.ja ? `/tsukaikata/${occasion.ja.slug}` : undefined;
  const en = occasion?.en ? `/en/use-cases/${occasion.en.slug}` : undefined;
  const ko = occasion?.ko ? `/ko/use-cases/${occasion.ko.slug}` : undefined;
  const canonical = locale === "en" ? (en ?? path) : locale === "ko" ? (ko ?? path) : (ja ?? path);
  return {
    canonical,
    languages: {
      ...(ja ? { ja } : {}),
      ...(en ? { en } : {}),
      ...(ko ? { ko } : {}),
      "x-default": ja ?? en ?? ko ?? path,
    },
  };
}

/**
 * Hreflang for one comparison article. The index falls through to the normal pair.
 *
 * A Japanese-only page such as 調整さん lists `ja` and `x-default` only.
 * Called from {@link hreflangAlternates} before the generic path swap, which
 * would otherwise send the language switcher URL into hreflang.
 */
function comparisonHreflang(path: string): HreflangAlternates | null {
  const jaMatch = /^\/hikaku\/([^/]+)$/.exec(path);
  const enMatch = /^\/en\/alternatives\/([^/]+)$/.exec(path);
  const koMatch = /^\/ko\/alternatives\/([^/]+)$/.exec(path);
  const match = jaMatch ?? enMatch ?? koMatch;
  if (!match) return null;

  const locale: Locale = jaMatch ? "ja" : enMatch ? "en" : "ko";
  // The slug group is present whenever the path matched.
  const slug = match[1]!;
  const item = getAlternativeBySlug(slug, locale);
  const ja = item?.ja ? `/hikaku/${item.ja.slug}` : undefined;
  const en = item?.en ? `/en/alternatives/${item.en.slug}` : undefined;
  const ko = item?.ko ? `/ko/alternatives/${item.ko.slug}` : undefined;
  const canonical = locale === "en" ? (en ?? path) : locale === "ko" ? (ko ?? path) : (ja ?? path);
  return {
    canonical,
    languages: {
      ...(ja ? { ja } : {}),
      ...(en ? { en } : {}),
      ...(ko ? { ko } : {}),
      "x-default": ja ?? en ?? ko ?? path,
    },
  };
}

/** Join a site origin and a path the way the sitemap already does. */
export function absoluteUrl(site: string, path: string): string {
  const origin = site.replace(/\/+$/, "");
  if (path === "/") return origin;
  return `${origin}${path}`;
}

/**
 * Absolute hreflang set for sitemap `<xhtml:link>` alternates.
 *
 * @param site - Origin without a trailing slash.
 * @param pathname - Either locale's path.
 * @returns Absolute canonical and language map.
 * @example
 * ```ts
 * absoluteHreflang("https://autoki.app", "/create");
 * ```
 */
export function absoluteHreflang(site: string, pathname: string): HreflangAlternates {
  const relative = hreflangAlternates(pathname);
  return {
    canonical: absoluteUrl(site, relative.canonical),
    languages: {
      // Omit a language the page does not have. Passing undefined builds "…appundefined".
      ...(relative.languages.ja ? { ja: absoluteUrl(site, relative.languages.ja) } : {}),
      ...(relative.languages.en ? { en: absoluteUrl(site, relative.languages.en) } : {}),
      ...(relative.languages.ko ? { ko: absoluteUrl(site, relative.languages.ko) } : {}),
      "x-default": absoluteUrl(site, relative.languages["x-default"]),
    },
  };
}

export type IndexableRoute = {
  ja: string | null;
  en: string | null;
  /** Present only for screens that exist under `/ko`. */
  ko?: string | null;
  priority: number;
  changeFrequency: "weekly" | "monthly";
};

/**
 * Every indexable Japanese/English pair. Event URLs stay out.
 *
 * The sitemap iterates this. Tests assert the English half so a new city
 * pair cannot ship in Japanese only.
 *
 * @returns Home, create, the time-difference index, and each catalog pair.
 * @example
 * ```ts
 * indexableRoutes().map((route) => route.en);
 * ```
 */
export function indexableRoutes(): IndexableRoute[] {
  return [
    { ja: "/", en: "/en", ko: "/ko", priority: 1, changeFrequency: "weekly" },
    { ja: "/create", en: "/en/create", ko: "/ko/create", priority: 0.8, changeFrequency: "monthly" },
    { ja: "/demo", en: "/en/demo", ko: "/ko/demo", priority: 0.7, changeFrequency: "monthly" },
    { ja: "/jisa", en: "/en/time-difference", priority: 0.8, changeFrequency: "weekly" },
    {
      ja: "/jisa/keisan",
      en: "/en/meeting-planner",
      priority: 0.9,
      changeFrequency: "weekly",
    },
    {
      ja: "/tsukaikata",
      en: "/en/use-cases",
      ko: "/ko/use-cases",
      priority: 0.8,
      changeFrequency: "weekly",
    },
    {
      ja: "/hikaku",
      en: "/en/alternatives",
      ko: "/ko/alternatives",
      priority: 0.8,
      changeFrequency: "weekly",
    },
    ...PAIRS.map((pair) => ({
      ja: `/jisa/${pair.slug}`,
      en: `/en/time-difference/${pair.slug}`,
      priority: 0.7,
      changeFrequency: "weekly" as const,
    })),
    ...OCCASIONS.map((occasion) => ({
      ja: occasion.ja ? `/tsukaikata/${occasion.ja.slug}` : null,
      en: occasion.en ? `/en/use-cases/${occasion.en.slug}` : null,
      // A Korean-only guide such as 한일 모임 still needs a sitemap row.
      ...(occasion.ko ? { ko: `/ko/use-cases/${occasion.ko.slug}` } : {}),
      priority: 0.6,
      changeFrequency: "monthly" as const,
    })),
    ...ALTERNATIVES.map((item) => ({
      ja: item.ja ? `/hikaku/${item.ja.slug}` : null,
      en: item.en ? `/en/alternatives/${item.en.slug}` : null,
      ...(item.ko ? { ko: `/ko/alternatives/${item.ko.slug}` } : {}),
      priority: 0.7,
      changeFrequency: "monthly" as const,
    })),
  ];
}

export type SitemapEntry = {
  url: string;
  lastModified: Date;
  changeFrequency: "weekly" | "monthly";
  priority: number;
  alternates: { languages: HreflangAlternates["languages"] };
};

/**
 * Sitemap rows for both locales, with shared hreflang alternates.
 *
 * @param site - Canonical origin.
 * @param lastModified - Stamp applied to every row.
 * @returns Japanese URL, English URL, then Korean URL when that screen exists.
 * @example
 * ```ts
 * buildSitemapEntries("https://autoki.app", new Date());
 * ```
 */
export function buildSitemapEntries(site: string, lastModified: Date): SitemapEntry[] {
  return indexableRoutes().flatMap((route) => {
    const source = route.ja ?? route.en ?? route.ko;
    // Every indexable route has at least one locale path.
    /* v8 ignore start */
    if (!source) return [];
    /* v8 ignore stop */
    const languages = absoluteHreflang(site, source).languages;
    const shared = {
      lastModified,
      changeFrequency: route.changeFrequency,
      priority: route.priority,
      alternates: { languages },
    };
    const rows: SitemapEntry[] = [];
    // A use case that exists in one language is still a sitemap URL.
    if (route.ja) rows.push({ url: absoluteUrl(site, route.ja), ...shared });
    if (route.en) rows.push({ url: absoluteUrl(site, route.en), ...shared });
    if (route.ko) rows.push({ url: absoluteUrl(site, route.ko), ...shared });
    return rows;
  });
}

type Route =
  | { kind: "home" }
  | { kind: "create" }
  | { kind: "demo" }
  | { kind: "time-index" }
  | { kind: "planner" }
  | { kind: "time-pair"; slug: string }
  | { kind: "use-index" }
  | { kind: "use-case"; slug: string; locale: Locale }
  | { kind: "compare-index" }
  | { kind: "compare"; slug: string; locale: Locale }
  | { kind: "event"; id: string; tail: "" | "/results" | "/created" | "/edit" }
  | { kind: "blog-index" }
  | { kind: "blog-post"; slug: string }
  | { kind: "raw"; pathname: string };

/**
 * The path a person sees, with next-intl's internal `/ja` prefix removed.
 *
 * `localePrefix: 'as-needed'` rewrites `/create` to `/ja/create`. `usePathname`
 * can report that internal path. Japanese URLs stay unprefixed everywhere else.
 *
 * @param pathname - A router path, possibly with a query or hash.
 * @returns A public path. `/ja` becomes `/`. `/ja/create` becomes `/create`.
 * @example
 * ```ts
 * publicPathname("/ja/create");
 * ```
 */
export function publicPathname(pathname: string | null | undefined): string {
  const raw = pathname?.split("#")[0]?.split("?")[0] || "/";
  const withSlash = raw.startsWith("/") ? raw : `/${raw}`;
  const path = withSlash.length > 1 && withSlash.endsWith("/") ? withSlash.slice(0, -1) : withSlash;
  // The default locale's internal segment is not part of the public URL.
  if (path === "/ja") return "/";
  if (path.startsWith("/ja/")) return path.slice(3);
  return path;
}

function normalizePathname(pathname: string): string {
  return publicPathname(pathname);
}

/**
 * Whether this path has a Korean document the header can link to.
 *
 * {@link LanguageSwitcher} calls this. Home, create, demo, an event, the
 * use-case index, and a guide with a Korean article return true. The
 * calculator, diary, and city pairs return false, so the
 * header omits 한국어 instead of opening `/en/meeting-planner` with
 * `hrefLang="ko"`. A comparison with a Korean article returns true.
 *
 * @param pathname - Current path, with or without a query string.
 * @returns True when `/ko` has this same screen.
 * @example
 * ```ts
 * hasKoreanPage("/jisa/keisan");
 * ```
 */
export function hasKoreanPage(pathname: string): boolean {
  return hasKoreanDocument(parseRoute(normalizePathname(pathname)));
}

function hasKoreanDocument(route: Route): boolean {
  if (
    route.kind === "home" ||
    route.kind === "create" ||
    route.kind === "demo" ||
    route.kind === "event" ||
    route.kind === "use-index" ||
    route.kind === "compare-index"
  ) {
    return true;
  }
  // Only the occasions that have a Korean article. 飲み会 stays on /ko.
  if (route.kind === "use-case") {
    return Boolean(getOccasionBySlug(route.slug, route.locale)?.ko);
  }
  // Only When2meet has a Korean comparison article. Doodle stays on /ko.
  if (route.kind === "compare") {
    return Boolean(getAlternativeBySlug(route.slug, route.locale)?.ko);
  }
  return false;
}

/** `/en` and `/ko` come off so a raw path can be prefixed again. */
function stripLocalePrefix(pathname: string): string {
  // `/en` and `/ko` are the home route, so a raw path is never exactly those.
  /* v8 ignore next */
  if (pathname === "/en" || pathname === "/ko") return "/";
  // A trailing slash is removed before this runs, so `/en/` never reaches the slice.
  if (pathname.startsWith("/en/")) return pathname.slice(3);
  if (pathname.startsWith("/ko/")) return pathname.slice(3);
  return pathname;
}

/** Unprefixed Japanese path, with `/en` or `/ko` in front for the other UIs. */
function corePath(locale: Locale, jaPath: string): string {
  if (locale === "en") return jaPath === "/" ? "/en" : `/en${jaPath}`;
  if (locale === "ko") return jaPath === "/" ? "/ko" : `/ko${jaPath}`;
  return jaPath;
}

function parseRoute(path: string): Route {
  if (path === "/" || path === "/en" || path === "/ko") return { kind: "home" };
  if (path === "/create" || path === "/en/create" || path === "/ko/create") return { kind: "create" };
  if (path === "/demo" || path === "/en/demo" || path === "/ko/demo") return { kind: "demo" };
  if (path === "/jisa" || path === "/en/time-difference") return { kind: "time-index" };
  // Before the city-pair regex so `/jisa/keisan` is not treated as a pair slug.
  if (path === "/jisa/keisan" || path === "/en/meeting-planner") return { kind: "planner" };
  if (path === "/tsukaikata" || path === "/en/use-cases" || path === "/ko/use-cases") {
    return { kind: "use-index" };
  }
  if (path === "/hikaku" || path === "/en/alternatives" || path === "/ko/alternatives") {
    return { kind: "compare-index" };
  }

  const jaUse = /^\/tsukaikata\/([^/]+)$/.exec(path);
  if (jaUse?.[1]) return { kind: "use-case", slug: jaUse[1], locale: "ja" };
  const enUse = /^\/en\/use-cases\/([^/]+)$/.exec(path);
  if (enUse?.[1]) return { kind: "use-case", slug: enUse[1], locale: "en" };
  const koUse = /^\/ko\/use-cases\/([^/]+)$/.exec(path);
  if (koUse?.[1]) return { kind: "use-case", slug: koUse[1], locale: "ko" };

  const jaAlt = /^\/hikaku\/([^/]+)$/.exec(path);
  if (jaAlt?.[1]) return { kind: "compare", slug: jaAlt[1], locale: "ja" };
  const enAlt = /^\/en\/alternatives\/([^/]+)$/.exec(path);
  if (enAlt?.[1]) return { kind: "compare", slug: enAlt[1], locale: "en" };
  const koAlt = /^\/ko\/alternatives\/([^/]+)$/.exec(path);
  if (koAlt?.[1]) return { kind: "compare", slug: koAlt[1], locale: "ko" };

  // City pairs use different slugs in the path (`jisa` vs `time-difference`).
  const jaPair = /^\/jisa\/([^/]+)$/.exec(path);
  if (jaPair) return { kind: "time-pair", slug: jaPair[1] };
  const enPair = /^\/en\/time-difference\/([^/]+)$/.exec(path);
  if (enPair) return { kind: "time-pair", slug: enPair[1] };

  if (path === "/blog" || path === "/en/blog") return { kind: "blog-index" };
  // `feed.xml` is a slug here so the language switcher keeps the feed URL.
  const blogPost = /^\/(?:en\/)?blog\/([^/]+)$/.exec(path);
  if (blogPost?.[1]) return { kind: "blog-post", slug: blogPost[1] };

  const event = /^\/(?:(?:en|ko)\/)?e\/([^/]+)(\/results|\/created|\/edit)?$/.exec(path);
  if (event) {
    return {
      kind: "event",
      id: event[1],
      tail: (event[2] as "" | "/results" | "/created" | "/edit" | undefined) ?? "",
    };
  }

  return { kind: "raw", pathname: path };
}

function formatRoute(route: Route, locale: Locale, options?: LocaleSwitchOptions): string {
  // Diary, city pairs, the calculator, and guides without a Korean article open /ko.
  // That home is Korean. It is not the English planner.
  if (locale === "ko" && !hasKoreanDocument(route)) return "/ko";
  if (route.kind === "home") return corePath(locale, "/");
  if (route.kind === "create") return corePath(locale, "/create");
  if (route.kind === "demo") return corePath(locale, "/demo");
  if (route.kind === "time-index") {
    return locale === "en" ? "/en/time-difference" : "/jisa";
  }
  if (route.kind === "planner") {
    return locale === "en" ? "/en/meeting-planner" : "/jisa/keisan";
  }
  if (route.kind === "time-pair") {
    return locale === "en"
      ? `/en/time-difference/${route.slug}`
      : `/jisa/${route.slug}`;
  }
  if (route.kind === "use-index") {
    return occasionIndexPath(locale);
  }
  if (route.kind === "use-case") {
    const occasion = getOccasionBySlug(route.slug, route.locale);
    const side = occasion?.[locale];
    // No translation: the language switcher opens the index instead of a 404.
    if (!side) return occasionIndexPath(locale);
    return occasionPath(side.slug, locale);
  }
  if (route.kind === "compare-index") {
    return alternativeIndexPath(locale);
  }
  if (route.kind === "compare") {
    const item = getAlternativeBySlug(route.slug, route.locale);
    const side = item?.[locale];
    // No translation: the language switcher opens the comparison index.
    if (!side) return alternativeIndexPath(locale);
    return alternativePath(side.slug, locale);
  }
  if (route.kind === "event") {
    return `${corePath(locale, `/e/${route.id}`)}${route.tail}`;
  }
  if (route.kind === "blog-index") return blogIndexPath(locale);
  if (route.kind === "blog-post") return blogSwitchPath(route.slug, locale, options?.blogPosts);

  // Unknown pages still switch by prefix so the header never dead-ends.
  const bare = stripLocalePrefix(route.pathname);
  if (locale === "en") {
    // A raw path is never exactly `/en`, so the stripped path is never `/`.
    /* v8 ignore next */
    if (bare === "/") return "/en";
    return `/en${bare}`;
  }
  // Korean pages without a document already returned `/ko` above.
  /* v8 ignore next */
  if (locale === "ko") return "/ko";
  return bare;
}
