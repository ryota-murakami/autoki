import { eventLocaleAction } from "../src/lib/i18n/locale-decision";
import { BASELINE_EVENT_ID, BASELINE_ORGANIZER_KEY } from "./fixtures/baseline";

/**
 * Locale stay matrix.
 *
 * One public URL per sitemap route kind, plus the shared event URLs the
 * sitemap leaves out. Each visitor is one cell of browser locale,
 * Accept-Language, and the switcher cookie (`null` is a fresh visit).
 * `e2e/locale-mix-*-stay.spec.ts` turns every cell into its own test.
 */

export type StayLang = "ja" | "en" | "ko";

export type StayPage = {
  /** Sitemap route kind, or an event tail. */
  kind: string;
  pathname: string;
  /** Extra query without `internal`. Organizer pages pass `key=`. */
  search?: string;
};

export type Visitor = {
  id: string;
  label: string;
  locale: string;
  acceptLanguage: string;
  /** `NEXT_LOCALE` after the language switcher. Null is a fresh visit. */
  cookie: StayLang | null;
  /** True when the switcher cookie is what this visitor would have saved. */
  switched: boolean;
};

const browsers = [
  { id: "ja", label: "ja browser", locale: "ja-JP", acceptLanguage: "ja-JP,ja;q=0.9" },
  { id: "en", label: "en browser", locale: "en-US", acceptLanguage: "en-US,en;q=0.9" },
  { id: "ko", label: "ko browser", locale: "ko-KR", acceptLanguage: "ko-KR,ko;q=0.9" },
  { id: "fr", label: "fr browser", locale: "fr-FR", acceptLanguage: "fr-FR,fr;q=0.9" },
  { id: "zh", label: "zh browser", locale: "zh-CN", acceptLanguage: "zh-CN,zh;q=0.9" },
] as const;

const savedCookies = [null, "ja", "en", "ko"] as const;

/**
 * Fresh visits and every saved switcher choice, plus two locale/header mismatches.
 *
 * The mismatches are the case where the browser locale and Accept-Language
 * disagree. The proxy reads Accept-Language, not the browser locale.
 */
export const visitors: readonly Visitor[] = [
  ...browsers.flatMap((browser) =>
    savedCookies.map((cookie) => ({
      id: cookie ? `${browser.id}-saved-${cookie}` : browser.id,
      label: cookie ? `${browser.label} with saved ${cookie}` : browser.label,
      locale: browser.locale,
      acceptLanguage: browser.acceptLanguage,
      cookie,
      switched: cookie !== null,
    })),
  ),
  {
    id: "ja-locale-en-language",
    label: "ja locale with en Accept-Language",
    locale: "ja-JP",
    acceptLanguage: "en-US,en;q=0.9",
    cookie: null,
    switched: false,
  },
  {
    id: "en-locale-ja-language",
    label: "en locale with ja Accept-Language",
    locale: "en-US",
    acceptLanguage: "ja-JP,ja;q=0.9",
    cookie: null,
    switched: false,
  },
];

const key = `key=${BASELINE_ORGANIZER_KEY}`;

function eventPages(prefix: "" | "/en" | "/ko"): StayPage[] {
  const id = BASELINE_EVENT_ID;
  return [
    { kind: "event", pathname: `${prefix}/e/${id}` },
    { kind: "event-results", pathname: `${prefix}/e/${id}/results`, search: key },
    { kind: "event-edit", pathname: `${prefix}/e/${id}/edit`, search: key },
    { kind: "event-created", pathname: `${prefix}/e/${id}/created`, search: key },
  ];
}

/**
 * One URL per sitemap route kind and locale that publishes that kind.
 *
 * City pairs, use-case articles, comparisons, and diary posts repeat one
 * template. Korean-only `hanil` is the use-case that has no ja/en twin.
 * Event URLs are not in the sitemap. With no switcher cookie they stay in
 * the URL language. A saved `NEXT_LOCALE` moves the event page to that
 * language. Blog, time-difference, and `/create` stay on the typed URL.
 */
export const pages: readonly StayPage[] = [
  { kind: "home", pathname: "/" },
  { kind: "create", pathname: "/create" },
  { kind: "demo", pathname: "/demo" },
  { kind: "time-index", pathname: "/jisa" },
  { kind: "time-pair", pathname: "/jisa/tokyo-seoul" },
  { kind: "planner", pathname: "/jisa/keisan" },
  { kind: "use-index", pathname: "/tsukaikata" },
  { kind: "use-case", pathname: "/tsukaikata/meeting" },
  { kind: "compare-index", pathname: "/hikaku" },
  { kind: "compare", pathname: "/hikaku/chouseisan" },
  { kind: "blog-index", pathname: "/blog" },
  { kind: "blog-post", pathname: "/blog/2026-10-22-hello" },
  ...eventPages(""),
  { kind: "home", pathname: "/en" },
  { kind: "create", pathname: "/en/create" },
  { kind: "demo", pathname: "/en/demo" },
  { kind: "time-index", pathname: "/en/time-difference" },
  { kind: "time-pair", pathname: "/en/time-difference/tokyo-seoul" },
  { kind: "planner", pathname: "/en/meeting-planner" },
  { kind: "use-index", pathname: "/en/use-cases" },
  { kind: "use-case", pathname: "/en/use-cases/holiday-party" },
  { kind: "compare-index", pathname: "/en/alternatives" },
  { kind: "compare", pathname: "/en/alternatives/doodle" },
  { kind: "blog-index", pathname: "/en/blog" },
  { kind: "blog-post", pathname: "/en/blog/2026-10-22-hello" },
  ...eventPages("/en"),
  { kind: "home", pathname: "/ko" },
  { kind: "create", pathname: "/ko/create" },
  { kind: "demo", pathname: "/ko/demo" },
  { kind: "use-index", pathname: "/ko/use-cases" },
  { kind: "use-case", pathname: "/ko/use-cases/songnyeonhoe" },
  { kind: "use-case-ko-only", pathname: "/ko/use-cases/hanil" },
  { kind: "compare-index", pathname: "/ko/alternatives" },
  { kind: "compare", pathname: "/ko/alternatives/when2meet" },
  ...eventPages("/ko"),
];

/**
 * Where an arrival should still be after the proxy runs.
 *
 * Exact `/` follows the saved cookie, then the top Accept-Language.
 * An event page follows `NEXT_LOCALE` when one is saved. Every other path
 * is the URL the visitor typed. `ja` stays on `/`. `en` and `ko` go to
 * their prefix. `fr` and `zh` fall back to `/en`.
 *
 * @param pathname - Public path the visitor opened.
 * @param visitor - Browser locale, Accept-Language, and saved cookie.
 * @returns The path and `<html lang>` that must hold for 3 seconds.
 */
export function settled(pathname: string, visitor: Visitor): { pathname: string; lang: StayLang } {
  const event = eventLocaleAction({
    pathname,
    cookieHeader: visitor.cookie ? `NEXT_LOCALE=${visitor.cookie}` : null,
    method: "GET",
    // page.goto is a document arrival. In-app clicks are not this helper.
    secFetchDest: "document",
    secFetchSite: "none",
    purpose: null,
    secPurpose: null,
  });
  // A saved language replaces the event URL. The query stays on the request.
  if (event.type === "redirect") return { pathname: event.pathname, lang: langOf(event.pathname) };
  if (pathname !== "/") return { pathname, lang: langOf(pathname) };
  if (visitor.cookie === "en") return { pathname: "/en", lang: "en" };
  if (visitor.cookie === "ko") return { pathname: "/ko", lang: "ko" };
  if (visitor.cookie === "ja") return { pathname: "/", lang: "ja" };
  const header = visitor.acceptLanguage.toLowerCase();
  // The proxy reads this header, not the browser locale.
  if (header.startsWith("ja")) return { pathname: "/", lang: "ja" };
  if (header.startsWith("ko")) return { pathname: "/ko", lang: "ko" };
  // en, and any other language (fr, zh), fall back to English.
  return { pathname: "/en", lang: "en" };
}

export function langOf(pathname: string): StayLang {
  if (pathname === "/en" || pathname.startsWith("/en/")) return "en";
  if (pathname === "/ko" || pathname.startsWith("/ko/")) return "ko";
  return "ja";
}

export function openPath(page: StayPage): string {
  const params = new URLSearchParams(page.search ?? "");
  params.set("internal", "1");
  return `${page.pathname}?${params.toString()}`;
}
