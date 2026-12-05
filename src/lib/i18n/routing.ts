import { defineRouting } from "next-intl/routing";

/**
 * Locale routing shared by the proxy and next-intl navigation.
 *
 * English URLs stay unprefixed (`localePrefix: 'as-needed'`,
 * `defaultLocale: 'en'`). Japanese is `/ja` and Korean is `/ko`.
 * `localeDetection` and `localeCookie` stay off. next-intl 4.16 with both
 * on redirects `NEXT_LOCALE=ko` from `/create` to `/ko/create`, redirects
 * Googlebot, redirects a same-origin `/`, and writes `NEXT_LOCALE` when
 * `/ko` is opened. {@link homeEntryAction} is the arrival rule those
 * options do not implement. A missing `Accept-Language` and a search
 * crawler stay on the unprefixed English URL. A top tag of `ja` goes to
 * `/ja` and `ko` goes to `/ko`. Anything else stays English.
 * `alternateLinks` stays off because hreflang is not a prefix
 * (`/ja/jisa` ↔ `/time-difference`).
 *
 * @example
 * ```ts
 * routing.defaultLocale;
 * ```
 */
export const routing = defineRouting({
  locales: ["ja", "en", "ko"],
  defaultLocale: "en",
  localePrefix: "as-needed",
  localeDetection: false,
  localeCookie: false,
  alternateLinks: false,
});
