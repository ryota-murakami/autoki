import { listPostRefs } from "@/lib/blog/posts";
import type { Locale } from "@/lib/i18n/messages";
import { localeFromCookieHeader as readLocaleCookie } from "@/lib/i18n/locale-cookie";
import { isLegacyJapanesePath, pathForLocale, publicPathname } from "@/lib/i18n/paths";

export {
  LOCALE_COOKIE_MAX_AGE_SECONDS,
  LOCALE_COOKIE_NAME,
  localeFromCookieHeader,
  rememberLocaleCookie,
} from "@/lib/i18n/locale-cookie";

/**
 * Search-engine crawlers. Playwright and HeadlessChrome are not in this list:
 * the locale suite has to see the same redirect a person gets.
 */
const SEARCH_CRAWLER_RE =
  /googlebot|bingbot|bingpreview|applebot|yandex|baiduspider|duckduckbot|slurp|google-inspectiontool|googleother|adsbot|mediapartners-google|storebot/i;

export type HomeEntryAction = { type: "stay" } | { type: "redirect"; pathname: string };

/**
 * Whether this user agent is a search crawler that must not be locale-redirected.
 *
 * Googlebot often sends `Accept-Language: en`. Redirecting `/` would drop the
 * Japanese document out of the index. Playwright is intentionally not matched.
 *
 * @param userAgent - Request `User-Agent`, or null when the header is absent.
 * @returns True for the search-crawler list only.
 * @example
 * ```ts
 * isSearchCrawler("Mozilla/5.0 (compatible; Googlebot/2.1)");
 * ```
 */
export function isSearchCrawler(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  return SEARCH_CRAWLER_RE.test(userAgent);
}

/**
 * A top-level arrival, not a click that already chose a URL inside the site.
 *
 * `page.goto` and a typed address send no `Sec-Fetch-Site`, or `none` /
 * `cross-site`. An in-app link (the logo to `/`) sends `same-origin` and
 * must not be rewritten. Prefetch and RSC payloads are not documents.
 *
 * @param headers - The two fetch metadata headers. Missing means an old client or curl.
 * @returns True when `/` may negotiate a language.
 * @example
 * ```ts
 * isSiteArrival({ secFetchDest: "document", secFetchSite: "none" });
 * ```
 */
export function isSiteArrival(headers: {
  secFetchDest: string | null;
  secFetchSite: string | null;
}): boolean {
  // Prefetch (`empty`) and images must not 307.
  if (headers.secFetchDest && headers.secFetchDest !== "document") return false;
  // The logo and the language switcher already point at a locale URL.
  if (headers.secFetchSite === "same-origin" || headers.secFetchSite === "same-site") return false;
  return true;
}

/**
 * Highest-q language tag in `Accept-Language`, or null when there is none.
 *
 * Equal weights keep the earlier tag. `*` competes on q and can win.
 * Region tags (`ja-JP`) use the language. A missing or empty header is null.
 *
 * @param header - `Accept-Language`, or null.
 * @returns The primary subtag of the winning tag, including `*` and languages we do not ship.
 * @example
 * ```ts
 * topLanguagePrimary("fr;q=0.4, en;q=0.9");
 * ```
 */
function topLanguagePrimary(header: string | null | undefined): string | null {
  if (!header) return null;
  let best: { primary: string; q: number } | null = null;
  for (const part of header.split(",")) {
    const piece = part.trim();
    // `,,` and a leading comma are empty slots.
    if (!piece) continue;
    const [rawTag, ...params] = piece.split(";").map((item) => item.trim());
    // `;q=1` has no language tag.
    if (!rawTag) continue;
    let q = 1;
    for (const param of params) {
      const match = /^q=([0-9.]+)$/.exec(param);
      if (!match) continue;
      const parsed = Number(match[1]);
      // `q=.` matches the pattern and is not a finite weight.
      q = Number.isFinite(parsed) ? parsed : 0;
    }
    const head = rawTag.split("-")[0];
    if (!head) continue;
    const primary = head.toLowerCase();
    // Equal weights keep the earlier tag. A higher q replaces it.
    if (!best || q > best.q) best = { primary, q };
  }
  return best?.primary ?? null;
}

/**
 * The visitor's first language, when it is one we ship.
 *
 * Only the highest-q tag is read. `fr;q=0.4, en;q=0.9` is `en`.
 * `fr-FR,fr;q=0.9,en;q=0.8` is null: French is first, and the lower `en`
 * is not consulted. `*` as the top tag (`*,en;q=0.5`) is null.
 * {@link homeEntryAction} maps a real unsupported language to English.
 *
 * @param header - `Accept-Language`, or null.
 * @returns `ja`, `en`, `ko`, or null when the first language is anything else.
 * @example
 * ```ts
 * preferredSupportedLocale("ko-KR,ko;q=0.9,en;q=0.8");
 * ```
 */
export function preferredSupportedLocale(header: string | null | undefined): Locale | null {
  const primary = topLanguagePrimary(header);
  if (primary === "ja" || primary === "en" || primary === "ko") return primary;
  return null;
}

/**
 * Language an arrival at `/` follows when the switcher cookie is absent.
 *
 * Missing, empty, and `*` stay unset so `/` is not rewritten.
 * `ja`, `en`, and `ko` are themselves. Any other language (`fr`, `zh`, `de`, `es`)
 * is English. The lower-q tags are not the reason: `fr;q=0.9,en;q=0.8` is
 * English because `fr` is not shipped. English is the unprefixed default,
 * so an English result does not redirect.
 *
 * @param header - `Accept-Language`, or null.
 * @returns The arrival locale, or null to stay on the English URL.
 * @example
 * ```ts
 * arrivalLocale("de-DE,de;q=0.9");
 * ```
 */
function arrivalLocale(header: string | null | undefined): Locale | null {
  const primary = topLanguagePrimary(header);
  // No tag, or `*` / a malformed token. Those are not a language to translate.
  if (!primary || !/^[a-z]{2,8}$/.test(primary)) return null;
  if (primary === "ja" || primary === "en" || primary === "ko") return primary;
  return "en";
}

let englishBlogSlugs: ReadonlySet<string> | null = null;
let japaneseBlogSlugs: ReadonlySet<string> | null = null;

/**
 * Diary slugs that exist only in Japanese.
 *
 * An old `/blog/<slug>` URL 404s once English owns the unprefixed diary.
 * The sets are read once per process. {@link homeEntryAction} calls this
 * before it decides to redirect that URL to `/ja/blog/<slug>`.
 */
function blogSlugSets(): { english: ReadonlySet<string>; japanese: ReadonlySet<string> } {
  if (!englishBlogSlugs || !japaneseBlogSlugs) {
    englishBlogSlugs = new Set(listPostRefs("en").map((post) => post.slug));
    japaneseBlogSlugs = new Set(listPostRefs("ja").map((post) => post.slug));
  }
  return { english: englishBlogSlugs, japanese: japaneseBlogSlugs };
}

function japaneseOnlyBlogSlug(pathname: string): boolean {
  const match = /^\/blog\/([^/]+)$/.exec(pathname);
  const slug = match?.[1];
  if (!slug || slug === "feed.xml") return false;
  const sets = blogSlugSets();
  return sets.japanese.has(slug) && !sets.english.has(slug);
}

/**
 * An English diary post that has no Japanese file.
 *
 * `pathForLocale` would send it to `/ja/blog/<slug>`, and that URL 404s.
 * The English page is the one that exists, so the arrival stays there.
 *
 * @param pathname - The Japanese URL `pathForLocale` would open.
 * @returns True when that slug is published in English and not in Japanese.
 */
function englishOnlyBlogPost(pathname: string): boolean {
  const match = /^\/ja\/blog\/([^/]+)$/.exec(pathname);
  const slug = match?.[1];
  if (!slug || slug === "feed.xml") return false;
  const sets = blogSlugSets();
  return sets.english.has(slug) && !sets.japanese.has(slug);
}

/**
 * Where a request should finish after English became the default locale.
 *
 * Unprefixed URLs are English. `/ja` is Japanese and `/ko` is Korean.
 * A saved switcher cookie wins over Accept-Language. On every path except
 * `/`, a saved `ko` does not move the URL — that is the 12/4 failure
 * (`/create` → `/ko/create`). A Japanese browser opening an old shared link
 * (`/create`, `/e/<id>`) is sent to `/ja/...`. A missing header, `*`, and
 * any top language other than `ja` or `ko` stay on English. Search crawlers
 * are not language-redirected. `/jisa`, `/hikaku`, `/tsukaikata`, and a
 * Japanese-only diary slug still move to `/ja/...` for crawlers, because
 * those paths have no English page.
 *
 * @param input - Path plus the headers that decide an arrival.
 * @returns Stay, or a temporary redirect to the public path.
 * @example
 * ```ts
 * homeEntryAction({
 *   pathname: "/",
 *   acceptLanguage: "ja-JP",
 *   cookieHeader: null,
 *   userAgent: "Mozilla/5.0",
 *   secFetchDest: "document",
 *   secFetchSite: "none",
 * });
 * ```
 */
export function homeEntryAction(input: {
  pathname: string;
  acceptLanguage: string | null;
  cookieHeader: string | null;
  userAgent: string | null;
  secFetchDest: string | null;
  secFetchSite: string | null;
}): HomeEntryAction {
  const original = input.pathname;
  // API, assets, and files are not pages. The diary feed is a real URL, so it
  // can still move between `/blog/feed.xml` and `/ja/blog/feed.xml`.
  if (skipIntlRewrite(original) && !original.endsWith("blog/feed.xml")) return { type: "stay" };

  const path = publicPathname(original);
  // `/ja` and `/ko` already name the language. A trailing slash, or a legacy
  // `/en` that peeled down to one of them, still has to land on the public path.
  if (path === "/ja" || path.startsWith("/ja/") || path === "/ko" || path.startsWith("/ko/")) {
    if (path !== original) return { type: "redirect", pathname: path };
    return { type: "stay" };
  }

  // These slugs 404 in English. The Japanese URL is always a different path.
  if (isLegacyJapanesePath(path) || japaneseOnlyBlogSlug(path)) {
    return { type: "redirect", pathname: pathForLocale(path, "ja") };
  }

  // Crawlers and in-app clicks keep the page. A legacy `/en` prefix still drops.
  if (isSearchCrawler(input.userAgent) || !isSiteArrival(input)) {
    if (path !== original) return { type: "redirect", pathname: path };
    return { type: "stay" };
  }

  const saved = readLocaleCookie(input.cookieHeader);
  const choice = saved ?? arrivalLocale(input.acceptLanguage);
  // Saved Korean must not pull `/create` or `/e/...` onto `/ko`. Home still follows it.
  if (saved === "ko" && path !== "/") {
    if (path !== original) return { type: "redirect", pathname: path };
    return { type: "stay" };
  }
  if (choice === "ja") {
    // The `/ja` prefix already returned, so this public path is not Japanese yet.
    const target = pathForLocale(path, "ja");
    // English-only diary posts have no `/ja/blog/<slug>` file. A 404 is worse than English.
    if (englishOnlyBlogPost(target)) {
      if (path !== original) return { type: "redirect", pathname: path };
      return { type: "stay" };
    }
    return { type: "redirect", pathname: target };
  }
  if (choice === "ko") {
    if (path === "/") return { type: "redirect", pathname: "/ko" };
    const target = pathForLocale(path, "ko");
    // No Korean document stays on the English URL. `/en/...` still drops the prefix.
    if (target === "/ko") {
      if (path !== original) return { type: "redirect", pathname: path };
      return { type: "stay" };
    }
    // `/ko` URLs already returned, so a page that has Korean copy always moves.
    return { type: "redirect", pathname: target };
  }
  // English, a missing header, `*`, or an unsupported top language.
  if (path !== original) return { type: "redirect", pathname: path };
  return { type: "stay" };
}

/**
 * Paths next-intl must not rewrite.
 *
 * Dots are files (`sitemap.xml`, `llms.txt`, images). Event cards keep the
 * route-group hash under `(ja)`, `(en)`, and `(ko)`, so a rewrite to
 * `/ja/e/.../opengraph-image` would 404 the unfurl.
 *
 * @param pathname - Path only.
 * @returns True when the proxy should call `NextResponse.next()` itself.
 * @example
 * ```ts
 * skipIntlRewrite("/blog/feed.xml");
 * ```
 */
export function skipIntlRewrite(pathname: string): boolean {
  if (pathname === "/api" || pathname.startsWith("/api/")) return true;
  if (pathname.startsWith("/_next") || pathname.startsWith("/_vercel")) return true;
  if (pathname.includes(".")) return true;
  if (pathname.includes("/opengraph-image") || pathname.includes("/twitter-image")) return true;
  if (pathname === "/apple-icon" || pathname.startsWith("/apple-icon/")) return true;
  return false;
}
