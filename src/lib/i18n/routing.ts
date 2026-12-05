import { defineRouting } from "next-intl/routing";

/**
 * Locale routing shared by the proxy and next-intl navigation.
 *
 * Japanese URLs stay unprefixed (`localePrefix: 'as-needed'`). `en` and `ko`
 * keep `/en` and `/ko`. `localeDetection` and `localeCookie` are off so a
 * `NEXT_LOCALE=ko` cookie cannot turn `/create` into `/ko/create`. The home
 * entry redirect lives in {@link homeEntryAction} and only runs for `/`.
 * `alternateLinks` stays off because our hreflang map is not a 1:1 prefix
 * (`/jisa` ↔ `/en/time-difference`).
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
