import { notFound } from "next/navigation";
import type { Locale } from "@/lib/i18n/messages";

/**
 * Pick the screen module for a `[locale]` param.
 *
 * Unit tests render the Japanese screen without a param. `en` and `ko` use
 * their modules. A Korean-less screen omits `ko` and 404s. Anything else
 * 404s so `/fr` cannot render Japanese under a fake locale.
 *
 * @param locale - `params.locale`, missing in direct unit calls.
 * @param pages - Screen for each language that has a document.
 * @returns The module to call.
 * @throws The Next.js not-found error when the language has no document.
 * @example
 * ```ts
 * pickLocale("en", { ja: JaHome, en: EnHome, ko: KoHome });
 * ```
 */
export function pickLocale<T>(locale: string | undefined, pages: { ja: T; en: T; ko?: T }): T {
  if (locale === "en") return pages.en;
  if (locale === "ko") {
    // Blog and city pairs have no Korean module.
    if (pages.ko === undefined) notFound();
    return pages.ko;
  }
  // A segment that is not a locale we ship.
  if (locale != null && locale !== "" && locale !== "ja") notFound();
  return pages.ja;
}

/**
 * 404 a whole segment when that language has no document there.
 *
 * `/jisa` is Japanese only. `/en/time-difference` is English only.
 * The segment layout calls this. A missing locale is the unit-test call,
 * which keeps rendering the screen the file was written for.
 *
 * @param locale - `params.locale`.
 * @param allowed - Languages that have this document.
 * @throws The Next.js not-found error for a real locale outside `allowed`.
 * @example
 * ```ts
 * guardLocale("en", ["ja"]);
 * ```
 */
export function guardLocale(locale: string | undefined, allowed: readonly Locale[]): void {
  // Direct renders in Vitest do not pass the dynamic segment.
  if (locale == null || locale === "") return;
  if (locale !== "ja" && locale !== "en" && locale !== "ko") notFound();
  if (!allowed.includes(locale)) notFound();
}
