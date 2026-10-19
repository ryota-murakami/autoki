import type { Locale } from "@/lib/i18n/messages";
import { PAIRS } from "@/lib/time-diff/pairs";

/**
 * Map a public pathname to the same screen in Japanese or English.
 *
 * Japanese stays on the unprefixed URLs (`/`, `/jisa/...`). English lives
 * under `/en`, with time-difference pages at `/en/time-difference/...`
 * because that is the query people search for. The language switcher,
 * sitemap, and hreflang tags all call this so the pairs cannot drift.
 *
 * @param pathname - Path only, with or without a query string.
 * @param locale - Locale the visitor should land in.
 * @returns The path for that locale, still without a query string.
 * @example
 * ```ts
 * pathForLocale("/jisa/tokyo-new-york", "en");
 * ```
 */
export function pathForLocale(pathname: string, locale: Locale): string {
  const route = parseRoute(normalizePathname(pathname));
  return formatRoute(route, locale);
}

/**
 * Locale implied by the URL. Anything outside `/en` stays Japanese.
 *
 * Layouts and the suggestion banner use this. Accept-Language is never
 * consulted here — crawlers must be able to fetch both languages.
 *
 * @param pathname - Path from the request or `usePathname()`.
 * @returns `en` only for `/en` and its children.
 * @example
 * ```ts
 * localeFromPathname("/en/create");
 * ```
 */
export function localeFromPathname(pathname: string): Locale {
  const path = normalizePathname(pathname);
  if (path === "/en" || path.startsWith("/en/")) return "en";
  return "ja";
}

/**
 * Language-switcher href, keeping `?key=` and create-prefill queries.
 *
 * @param pathname - Current path.
 * @param search - Raw query without a leading `?`, or with one.
 * @param locale - Locale to open.
 * @returns Path plus the original query when there is one.
 * @example
 * ```ts
 * switchLocaleHref("/e/abc/results", "key=secret", "en");
 * ```
 */
export function switchLocaleHref(pathname: string, search: string, locale: Locale): string {
  const path = pathForLocale(pathname, locale);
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

/** Home URL for a locale. @example homePath("en") */
export function homePath(locale: Locale): string {
  return pathForLocale("/", locale);
}

/** Create-form URL for a locale. @example createPath("en") */
export function createPath(locale: Locale): string {
  return pathForLocale("/create", locale);
}

/** Time-difference index for a locale. @example timeDiffIndexPath("en") */
export function timeDiffIndexPath(locale: Locale): string {
  return pathForLocale("/jisa", locale);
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
  return pathForLocale(`/jisa/${slug}`, locale);
}

/**
 * Event share, results, or created URL.
 *
 * @param id - Event id.
 * @param locale - UI locale. English links are what the English UI copies.
 * @param tail - `""`, `/results`, or `/created`.
 * @returns Locale-specific event path without a query.
 * @example
 * ```ts
 * eventPath("abc", "en", "/results");
 * ```
 */
export function eventPath(
  id: string,
  locale: Locale,
  tail: "" | "/results" | "/created" = "",
): string {
  return pathForLocale(`/e/${id}${tail}`, locale);
}

export type HreflangAlternates = {
  canonical: string;
  languages: {
    ja: string;
    en: string;
    "x-default": string;
  };
};

/**
 * Canonical plus ja / en / x-default for one public page.
 *
 * `x-default` is the Japanese URL. That is the unprefixed site, and we do
 * not negotiate language, so unmatched crawlers should keep the original.
 *
 * @param pathname - Either locale's path for the page.
 * @returns Relative alternates. Next resolves them with `metadataBase`.
 * @example
 * ```ts
 * hreflangAlternates("/en/time-difference/tokyo-new-york");
 * ```
 */
export function hreflangAlternates(pathname: string): HreflangAlternates {
  const ja = pathForLocale(pathname, "ja");
  const en = pathForLocale(pathname, "en");
  const canonical = localeFromPathname(pathname) === "en" ? en : ja;
  return {
    canonical,
    languages: {
      ja,
      en,
      "x-default": ja,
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
      ja: absoluteUrl(site, relative.languages.ja),
      en: absoluteUrl(site, relative.languages.en),
      "x-default": absoluteUrl(site, relative.languages["x-default"]),
    },
  };
}

export type IndexableRoute = {
  ja: string;
  en: string;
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
    { ja: "/", en: "/en", priority: 1, changeFrequency: "weekly" },
    { ja: "/create", en: "/en/create", priority: 0.8, changeFrequency: "monthly" },
    { ja: "/jisa", en: "/en/time-difference", priority: 0.8, changeFrequency: "weekly" },
    ...PAIRS.map((pair) => ({
      ja: `/jisa/${pair.slug}`,
      en: `/en/time-difference/${pair.slug}`,
      priority: 0.7,
      changeFrequency: "weekly" as const,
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
 * @returns Japanese URL then English URL for each {@link indexableRoutes} entry.
 * @example
 * ```ts
 * buildSitemapEntries("https://autoki.app", new Date());
 * ```
 */
export function buildSitemapEntries(site: string, lastModified: Date): SitemapEntry[] {
  return indexableRoutes().flatMap((route) => {
    const languages = absoluteHreflang(site, route.ja).languages;
    const shared = {
      lastModified,
      changeFrequency: route.changeFrequency,
      priority: route.priority,
      alternates: { languages },
    };
    return [
      { url: absoluteUrl(site, route.ja), ...shared },
      { url: absoluteUrl(site, route.en), ...shared },
    ];
  });
}

type Route =
  | { kind: "home" }
  | { kind: "create" }
  | { kind: "time-index" }
  | { kind: "time-pair"; slug: string }
  | { kind: "event"; id: string; tail: "" | "/results" | "/created" }
  | { kind: "raw"; pathname: string };

function normalizePathname(pathname: string): string {
  const path = pathname.split("#")[0]?.split("?")[0] || "/";
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  if (!path.startsWith("/")) return `/${path}`;
  return path;
}

function parseRoute(path: string): Route {
  if (path === "/" || path === "/en") return { kind: "home" };
  if (path === "/create" || path === "/en/create") return { kind: "create" };
  if (path === "/jisa" || path === "/en/time-difference") return { kind: "time-index" };

  // City pairs use different slugs in the path (`jisa` vs `time-difference`).
  const jaPair = /^\/jisa\/([^/]+)$/.exec(path);
  if (jaPair) return { kind: "time-pair", slug: jaPair[1] };
  const enPair = /^\/en\/time-difference\/([^/]+)$/.exec(path);
  if (enPair) return { kind: "time-pair", slug: enPair[1] };

  const event = /^\/(?:en\/)?e\/([^/]+)(\/results|\/created)?$/.exec(path);
  if (event) {
    return {
      kind: "event",
      id: event[1],
      tail: (event[2] as "" | "/results" | "/created" | undefined) ?? "",
    };
  }

  return { kind: "raw", pathname: path };
}

function formatRoute(route: Route, locale: Locale): string {
  if (route.kind === "home") return locale === "en" ? "/en" : "/";
  if (route.kind === "create") return locale === "en" ? "/en/create" : "/create";
  if (route.kind === "time-index") {
    return locale === "en" ? "/en/time-difference" : "/jisa";
  }
  if (route.kind === "time-pair") {
    return locale === "en"
      ? `/en/time-difference/${route.slug}`
      : `/jisa/${route.slug}`;
  }
  if (route.kind === "event") {
    const base = locale === "en" ? `/en/e/${route.id}` : `/e/${route.id}`;
    return `${base}${route.tail}`;
  }

  // Unknown pages still switch by prefix so the header never dead-ends.
  if (locale === "en") {
    if (route.pathname === "/en" || route.pathname.startsWith("/en/")) return route.pathname;
    return `/en${route.pathname}`;
  }
  if (route.pathname === "/en") return "/";
  if (route.pathname.startsWith("/en/")) return route.pathname.slice(3) || "/";
  return route.pathname;
}
