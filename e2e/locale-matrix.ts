import { BASELINE_EVENT_ID, BASELINE_ORGANIZER_KEY } from "./fixtures/baseline";
import { homeEntryAction } from "../src/lib/i18n/locale-decision";
import { localeFromPathname } from "../src/lib/i18n/paths";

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

function eventPages(prefix: "" | "/ja" | "/ko" | "/en"): StayPage[] {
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
 * Event URLs are not in the sitemap. They are here because a shared link
 * must not change language.
 */
export const pages: readonly StayPage[] = [
  { kind: "home", pathname: "/" },
  { kind: "create", pathname: "/create" },
  { kind: "demo", pathname: "/demo" },
  { kind: "time-index", pathname: "/time-difference" },
  { kind: "time-pair", pathname: "/time-difference/tokyo-seoul" },
  { kind: "planner", pathname: "/meeting-planner" },
  { kind: "use-index", pathname: "/use-cases" },
  { kind: "use-case", pathname: "/use-cases/holiday-party" },
  { kind: "compare-index", pathname: "/alternatives" },
  { kind: "compare", pathname: "/alternatives/doodle" },
  { kind: "blog-index", pathname: "/blog" },
  { kind: "blog-post", pathname: "/blog/2026-10-22-hello" },
  ...eventPages(""),
  { kind: "home", pathname: "/ja" },
  { kind: "create", pathname: "/ja/create" },
  { kind: "demo", pathname: "/ja/demo" },
  { kind: "time-index", pathname: "/ja/jisa" },
  { kind: "time-pair", pathname: "/ja/jisa/tokyo-seoul" },
  { kind: "planner", pathname: "/ja/jisa/keisan" },
  { kind: "use-index", pathname: "/ja/tsukaikata" },
  { kind: "use-case", pathname: "/ja/tsukaikata/meeting" },
  { kind: "compare-index", pathname: "/ja/hikaku" },
  { kind: "compare", pathname: "/ja/hikaku/chouseisan" },
  { kind: "blog-index", pathname: "/ja/blog" },
  { kind: "blog-post", pathname: "/ja/blog/2026-10-22-hello" },
  ...eventPages("/ja"),
  // Old shared links and the previous English prefix. They must not 404.
  { kind: "time-index", pathname: "/jisa" },
  { kind: "planner", pathname: "/jisa/keisan" },
  { kind: "use-index", pathname: "/tsukaikata" },
  { kind: "compare-index", pathname: "/hikaku" },
  { kind: "home", pathname: "/en" },
  { kind: "create", pathname: "/en/create" },
  ...eventPages("/en"),
  { kind: "home", pathname: "/ko" },
  { kind: "create", pathname: "/ko/create" },
  { kind: "demo", pathname: "/ko/demo" },
  { kind: "use-index", pathname: "/ko/use-cases" },
  { kind: "use-case", pathname: "/ko/use-cases/songnyeonhoe" },
  { kind: "use-case-ko-only", pathname: "/ko/use-cases/hanil" },
  ...eventPages("/ko"),
];

/**
 * Where an arrival should still be after the proxy runs.
 *
 * This calls {@link homeEntryAction} so the matrix cannot drift from the proxy.
 * Unprefixed URLs are English. `ja` moves to `/ja`. `ko` moves to `/ko` when
 * that page exists. A saved cookie wins, except saved `ko` does not move
 * `/create` or `/e/...`.
 *
 * @param pathname - Public path the visitor opened.
 * @param visitor - Browser locale, Accept-Language, and saved cookie.
 * @returns The path and `<html lang>` that must hold for 3 seconds.
 */
export function settled(pathname: string, visitor: Visitor): { pathname: string; lang: StayLang } {
  const action = homeEntryAction({
    pathname,
    acceptLanguage: visitor.acceptLanguage,
    cookieHeader: visitor.cookie ? `NEXT_LOCALE=${visitor.cookie}` : null,
    userAgent: "Mozilla/5.0",
    secFetchDest: "document",
    secFetchSite: "none",
  });
  const landed = action.type === "redirect" ? action.pathname : pathname;
  return { pathname: landed, lang: langOf(landed) };
}

export function langOf(pathname: string): StayLang {
  const locale = localeFromPathname(pathname);
  return locale;
}

export function openPath(page: StayPage): string {
  const params = new URLSearchParams(page.search ?? "");
  params.set("internal", "1");
  return `${page.pathname}?${params.toString()}`;
}
