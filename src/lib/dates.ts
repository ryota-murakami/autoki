import { format } from "date-fns";
import { enUS, ja, ko } from "date-fns/locale";
import type { Locale } from "@/lib/i18n/messages";

/**
 * Parse `yyyy-MM-dd` as a local calendar day (not UTC midnight).
 *
 * UTC parsing would shift the weekday for viewers west of UTC.
 *
 * @param date - `Date` or `yyyy-MM-dd`.
 */
function toCalendarDate(date: Date | string): Date {
  if (date instanceof Date) return date;
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * date-fns locale object for Autoki UI language.
 *
 * Used by {@link formatLocalizedDate} and calendar labels so weekday names
 * follow JA/EN instead of the runtime default.
 *
 * @param locale - Autoki UI locale from {@link useI18n}.
 * @returns `ja`, `ko`, or `enUS` date-fns locale.
 */
export function dateFnsLocale(locale: Locale) {
  if (locale === "en") return enUS;
  if (locale === "ko") return ko;
  return ja;
}

/**
 * Calendar day heading with localized weekday.
 *
 * JA is `10月19日 (月)`; KO is `10월 19일 (월)`; EN is `Oct 19 (Mon)`.
 *
 * @param date - `Date` or `yyyy-MM-dd` string (parsed as a calendar day).
 * @param locale - Autoki UI locale.
 * @returns Localized day label.
 * @example
 * ```ts
 * formatLocalizedDate("2026-10-19", "ja"); // "10月19日 (月)"
 * ```
 */
export function formatLocalizedDate(
  date: Date | string,
  locale: Locale,
): string {
  const value = toCalendarDate(date);
  if (locale === "ja") {
    return format(value, "M月d日 (E)", { locale: ja });
  }
  if (locale === "ko") {
    return format(value, "M월 d일 (E)", { locale: ko });
  }
  return format(value, "MMM d (EEE)", { locale: enUS });
}

/**
 * Calendar day without a weekday, for a short create-form hint.
 *
 * {@link formatCreateCandidatePeriod} calls this. JA is `12月23日`; KO is
 * `12월 23일`; EN is `Dec 23`.
 *
 * @param date - `Date` or `yyyy-MM-dd` string (parsed as a calendar day).
 * @param locale - Autoki UI locale.
 * @returns Localized day with no weekday.
 * @example
 * ```ts
 * formatLocalizedDay("2026-12-23", "ja"); // "12月23日"
 * ```
 */
export function formatLocalizedDay(date: Date | string, locale: Locale): string {
  const value = toCalendarDate(date);
  if (locale === "ja") {
    return format(value, "M月d日", { locale: ja });
  }
  if (locale === "ko") {
    return format(value, "M월 d일", { locale: ko });
  }
  return format(value, "MMM d", { locale: enUS });
}

/**
 * Start–end label for the days already on the create form.
 *
 * The title hint calls this. One day stays a single date. Japanese joins
 * with `〜`; English and Korean join with `–`.
 *
 * @param start - First candidate day, `yyyy-MM-dd`.
 * @param end - Last candidate day, `yyyy-MM-dd`.
 * @param locale - Autoki UI locale.
 * @returns Localized period, or one day when both ends match.
 * @example
 * ```ts
 * formatCreateCandidatePeriod("2026-12-23", "2026-12-29", "ja");
 * ```
 */
export function formatCreateCandidatePeriod(
  start: string,
  end: string,
  locale: Locale,
): string {
  const startLabel = formatLocalizedDay(start, locale);
  // One remaining day is not a range.
  if (start === end) return startLabel;
  const endLabel = formatLocalizedDay(end, locale);
  if (locale === "ja") return `${startLabel}〜${endLabel}`;
  return `${startLabel}–${endLabel}`;
}

/**
 * Day + clock label in the active UI language.
 *
 * @param date - Instant already in the desired wall-clock zone.
 * @param locale - Autoki UI locale.
 * @returns Localized day and `HH:mm`.
 */
export function formatLocalizedDateTime(date: Date, locale: Locale): string {
  if (locale === "ja") {
    return format(date, "M月d日 (E) HH:mm", { locale: ja });
  }
  if (locale === "ko") {
    return format(date, "M월 d일 (E) HH:mm", { locale: ko });
  }
  return format(date, "MMM d (EEE) HH:mm", { locale: enUS });
}

/**
 * Compact day header for heatmap / person-table columns.
 *
 * @param date - `Date` or `yyyy-MM-dd`.
 * @param locale - Autoki UI locale.
 * @returns Short localized day (`10/19 (月)` / `10/19 (월)` / `10/19 (Mon)`).
 */
export function formatLocalizedDateShort(
  date: Date | string,
  locale: Locale,
): string {
  const value = toCalendarDate(date);
  if (locale === "ja") {
    return format(value, "M/d (E)", { locale: ja });
  }
  if (locale === "ko") {
    return format(value, "M/d (E)", { locale: ko });
  }
  return format(value, "M/d (EEE)", { locale: enUS });
}
