import { defineRouting } from "next-intl/routing";

/**
 * Locale routing shared by the proxy and next-intl navigation.
 *
 * Japanese URLs stay unprefixed (`localePrefix: 'as-needed'`). `en` and `ko`
 * keep `/en` and `/ko`. `localeDetection` and `localeCookie` stay off.
 * next-intl 4.16 with both on redirects `NEXT_LOCALE=ko` from `/create` to
 * `/ko/create`, follows `fr,en;q=0.8` through to `/en`, leaves
 * `en;q=0.9, *;q=0.1` on `/`, redirects Googlebot, redirects a same-origin
 * `/`, and writes `NEXT_LOCALE` when `/ko` is opened. {@link homeEntryAction}
 * is the arrival rule those options do not implement. `alternateLinks` stays
 * off because hreflang is not a prefix (`/jisa` ↔ `/en/time-difference`).
 *
 * @example
 * ```ts
 * routing.defaultLocale;
 * ```
 */
export const routing = defineRouting({
  locales: ["ja", "en", "ko"],
  defaultLocale: "ja",
  localePrefix: "as-needed",
  localeDetection: false,
  localeCookie: false,
  alternateLinks: false,
});
