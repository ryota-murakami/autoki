import type { Locale } from "@/lib/i18n/messages";

/** Cookie the language switcher writes. next-intl does not read it (`localeCookie: false`). */
export const LOCALE_COOKIE_NAME = "NEXT_LOCALE";

/** One year. The switcher choice outlives a browser restart. */
export const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

const LOCALE_COOKIE_RE = new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE_NAME}=(ja|en|ko)(?:;|$)`);

/**
 * `NEXT_LOCALE` when the switcher set it to ja, en, or ko.
 *
 * Any other value is ignored. Visiting `/ko` does not write this cookie;
 * only the language switcher does, so a shared Korean link cannot stick.
 * This file does not import the diary loader: the switcher is a client component.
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
