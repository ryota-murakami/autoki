import type { Locale } from "@/lib/i18n/messages";

/** Cookie the language switcher writes. next-intl does not read it (`localeCookie: false`). */
export const LOCALE_COOKIE_NAME = "NEXT_LOCALE";

/** One year. The switcher choice outlives a browser restart. */
export const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/**
 * Search-engine crawlers. Playwright and HeadlessChrome are not in this list:
 * the locale suite has to see the same redirect a person gets.
 */
const SEARCH_CRAWLER_RE =
  /googlebot|bingbot|bingpreview|applebot|yandex|baiduspider|duckduckbot|slurp|google-inspectiontool|googleother|adsbot|mediapartners-google|storebot/i;

const LOCALE_COOKIE_RE = new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE_NAME}=(ja|en|ko)(?:;|$)`);

export type HomeEntryAction = { type: "stay" } | { type: "redirect"; pathname: "/en" | "/ko" };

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
 * Missing, empty, and `*` stay unset so the Japanese URL is not rewritten.
 * `ja`, `en`, and `ko` are themselves. Any other language (`fr`, `zh`, `de`, `es`)
 * is English. The lower-q tags are not the reason: `fr;q=0.9,en;q=0.8` is
 * English because `fr` is not shipped.
 *
 * @param header - `Accept-Language`, or null.
 * @returns The arrival locale, or null to stay on `/`.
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

/**
 * `NEXT_LOCALE` when the switcher set it to ja, en, or ko.
 *
 * Any other value is ignored. Visiting `/ko` does not write this cookie;
 * only the language switcher does, so a shared Korean link cannot stick.
 *
 * @param cookieHeader - The raw `Cookie` header.
 * @returns The saved locale, or null.
 * @example
 * ```ts
 * localeFromCookieHeader("NEXT_LOCALE=ko");
 * ```
 */
export function localeFromCookieHeader(cookieHeader: string | null | undefined): Locale | null {
  if (!cookieHeader) return null;
  const value = LOCALE_COOKIE_RE.exec(cookieHeader)?.[1];
  if (value === "ja" || value === "en" || value === "ko") return value;
  return null;
}

/**
 * `document.cookie` text for a language-switcher click.
 *
 * `Secure` is omitted so the e2e server on http://localhost can store it.
 * SameSite=Lax still sends it on the next top-level GET.
 *
 * @param locale - The language the person clicked.
 * @returns One cookie assignment, without a domain.
 * @example
 * ```ts
 * rememberLocaleCookie("ko");
 * ```
 */
export function rememberLocaleCookie(locale: Locale): string {
  return `${LOCALE_COOKIE_NAME}=${locale}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
}

/**
 * What to do with a request to `/`.
 *
 * Every other path stays. `/create` and `/e/...` are explicit Japanese even
 * when the cookie says ko, which is the 12/4 failure (`/create` → `/ko/create`).
 * `/` negotiates only on a fresh arrival: the saved switcher choice wins.
 * Otherwise the top `Accept-Language` tag: ja stays, en and ko redirect, and
 * any other language redirects to `/en`. A missing header and `*` stay.
 *
 * @param input - Path plus the headers that decide an arrival.
 * @returns Stay, or a temporary redirect to `/en` or `/ko`.
 * @example
 * ```ts
 * homeEntryAction({
 *   pathname: "/",
 *   acceptLanguage: "ko-KR",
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
  // Deep links and shared event URLs are the language in the path.
  if (input.pathname !== "/") return { type: "stay" };
  // Crawlers keep the URL they fetched.
  if (isSearchCrawler(input.userAgent)) return { type: "stay" };
  // An in-app click on `/` is the Japanese home, even if a cookie exists.
  if (!isSiteArrival(input)) return { type: "stay" };
  const saved = localeFromCookieHeader(input.cookieHeader);
  // The switcher cookie wins. With no cookie, an unsupported language is English.
  const choice = saved ?? arrivalLocale(input.acceptLanguage);
  if (choice === "en") return { type: "redirect", pathname: "/en" };
  if (choice === "ko") return { type: "redirect", pathname: "/ko" };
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
