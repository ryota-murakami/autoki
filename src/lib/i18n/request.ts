import { notFound } from "next/navigation";
import { getRequestConfig } from "next-intl/server";
import { getMessages, type Locale } from "@/lib/i18n/messages";
import { routing } from "@/lib/i18n/routing";

/**
 * True when `value` is one of the locales in {@link routing}.
 *
 * @param value - A segment or an explicit `getTranslations` override.
 * @returns Whether `getMessages` can load it.
 * @example
 * ```ts
 * isRoutingLocale("ja");
 * ```
 */
export function isRoutingLocale(value: string): value is Locale {
  return routing.locales.some((locale) => locale === value);
}

/**
 * Messages for the locale the URL already selected.
 *
 * `requestLocale` is the `X-NEXT-INTL-LOCALE` header the middleware set,
 * which matches the `[locale]` segment after the rewrite. An explicit
 * `locale` argument wins when a server helper was called with one. Neither
 * value is read from `Accept-Language`. An unknown value 404s here so a
 * forged header cannot load the Japanese catalog.
 *
 * @param locale - Explicit override, when the caller passed one.
 * @param requestLocale - The segment the proxy matched.
 * @returns The catalog for that locale.
 * @throws Next.js not-found when the segment is not ja, en, or ko.
 * @example
 * ```ts
 * await requestConfig({ locale: "ja", requestLocale: Promise.resolve("ja") });
 * ```
 */
const requestConfig = getRequestConfig(async ({ locale, requestLocale }) => {
  const resolved = locale || (await requestLocale);
  if (!resolved || !isRoutingLocale(resolved)) notFound();
  return {
    locale: resolved,
    messages: getMessages(resolved),
  };
});

export default requestConfig;
