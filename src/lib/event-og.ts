import type { Locale } from "@/lib/i18n/messages";
import { localeFromPathname } from "@/lib/i18n/paths";
import { generateSlotKeys, parseSlotKey, type EventSlotConfig } from "@/lib/slots";
import {
  EN_OG_IMAGE_ALT,
  EN_OG_IMAGE_PATH,
  KO_OG_IMAGE_ALT,
  KO_OG_IMAGE_PATH,
  OG_IMAGE_ALT,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
} from "@/lib/site";

/**
 * Fields the share card may read. Answer rows are intentionally absent.
 *
 * Titles and candidate days are already on the public page. Names, counts,
 * and the organizer key must not reach the image.
 */
export type EventOgSource = Partial<
  Pick<
    EventSlotConfig,
    | "organizerTimezone"
    | "dateMode"
    | "rangeStart"
    | "rangeEnd"
    | "specificDays"
    | "specificDatetimes"
    | "timeStart"
    | "timeEnd"
    | "slotDurationMinutes"
    | "timeStartMinutes"
    | "timeEndMinutes"
    | "addedSlots"
    | "removedSlots"
    | "excludedDays"
  >
> & { title?: string | null };

export type EventOgImage = {
  url: string;
  width: number;
  height: number;
  alt: string;
};

/** Copy painted on the card. Kept here so tests and the renderer share one string. */
export const EVENT_OG_CTA = {
  ja: "空いている時間をタップで回答",
  en: "Tap the times you're free",
  ko: "되는 시간을 눌러 답해 주세요",
} as const;

export const EVENT_OG_BRAND = {
  ja: "あうとき",
  en: "Autoki",
  ko: "Autoki",
} as const;

/**
 * Suffix Next appends because these files live under a route group.
 *
 * `(ja)` and `(en)` make `opengraph-image.tsx` a hashed route. The hash is
 * `djb2(segment).toString(36).slice(0, 6)` of `/(ja)/e/[id]` and
 * `/(en)/en/e/[id]` (leading slash included, matching the build manifest).
 * {@link eventOgImagePath} must use the same suffix the build emits, or unfurls 404.
 */
export const JA_EVENT_OG_SUFFIX = "1qystc";
export const EN_EVENT_OG_SUFFIX = "1mfkpi";
/** `djb2("/(ko)/ko/e/[id]").toString(36).slice(0, 6)`, matching Next's metadata route. */
export const KO_EVENT_OG_SUFFIX = "11fy2y";

const SHARE_PATH = /^\/(?:(?:en|ko)\/)?e\/([^/]+)$/;
const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const JA_WEEK = ["日", "月", "火", "水", "木", "金", "土"] as const;
const KO_WEEK = ["일", "월", "화", "수", "목", "금", "토"] as const;
const EN_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/**
 * Public id of a share URL, ignoring query and hash.
 *
 * Metadata calls this so `/e/:id/results` and `/created` stay on the common
 * card. Only the invite URL gets a per-event image.
 *
 * @param path - Path from {@link eventPageMetadata}, possibly with `?utm_`.
 * @returns The id, or null when the path is not an invite page.
 * @example
 * ```ts
 * eventIdFromSharePath("/e/abc?utm_source=copy");
 * ```
 */
export function eventIdFromSharePath(path: string): string | null {
  // split always returns a string at [0].
  /* v8 ignore next */
  const pathname = path.split("#")[0]?.split("?")[0] ?? "";
  const match = SHARE_PATH.exec(pathname);
  return match?.[1] ?? null;
}

/**
 * Route of the generated card, including the route-group suffix.
 *
 * @param id - Public event id.
 * @param locale - Share page locale. English lives under `/en`.
 * @returns Path browsers and unfurl bots request.
 * @example
 * ```ts
 * eventOgImagePath("abc", "ja");
 * ```
 */
export function eventOgImagePath(id: string, locale: Locale): string {
  if (locale === "en") {
    return `/en/e/${id}/opengraph-image-${EN_EVENT_OG_SUFFIX}`;
  }
  if (locale === "ko") {
    return `/ko/e/${id}/opengraph-image-${KO_EVENT_OG_SUFFIX}`;
  }
  return `/e/${id}/opengraph-image-${JA_EVENT_OG_SUFFIX}`;
}

/**
 * Candidate days as `yyyy-MM-dd`, earliest first.
 *
 * Slot generation is the same list the answer grid shows, including days
 * added or removed after create. A row that cannot be read contributes no
 * dates instead of failing the card.
 *
 * @param event - Title plus the slot columns. Answer data is not accepted.
 * @returns Unique calendar days, or an empty list.
 * @example
 * ```ts
 * eventOgDates({ dateMode: "range", rangeStart: "2026-11-20", rangeEnd: "2026-11-27", timeStart: 9, timeEnd: 18 });
 * ```
 */
export function eventOgDates(event: EventOgSource): string[] {
  // Without a mode there is nothing to place on the card.
  if (!event.dateMode) return [];
  let keys: string[] = [];
  try {
    keys = generateSlotKeys({
      organizerTimezone: event.organizerTimezone || "UTC",
      dateMode: event.dateMode,
      rangeStart: event.rangeStart,
      rangeEnd: event.rangeEnd,
      specificDays: event.specificDays,
      specificDatetimes: event.specificDatetimes,
      timeStart: event.timeStart ?? 0,
      timeEnd: event.timeEnd ?? 24,
      slotDurationMinutes: event.slotDurationMinutes,
      timeStartMinutes: event.timeStartMinutes,
      timeEndMinutes: event.timeEndMinutes,
      addedSlots: event.addedSlots,
      removedSlots: event.removedSlots,
      excludedDays: event.excludedDays,
    });
  } catch {
    return [];
  }

  const dates = new Set<string>();
  for (const key of keys) {
    const date = parseSlotKey(key).date;
    // Generated and stored keys are yyyy-MM-dd, so this filter never drops one.
    /* v8 ignore next */
    if (!DAY_KEY.test(date)) continue;
    dates.add(date);
  }
  return [...dates].sort();
}

/**
 * Weekday of a calendar day, independent of the server time zone.
 *
 * `Date.UTC` plus `getUTCDay` reads the y-m-d itself. Local `format()` would
 * shift the weekday on hosts west of UTC.
 *
 * @param isoDate - `yyyy-MM-dd`.
 * @returns 0 for Sunday through 6 for Saturday.
 */
function weekdayIndex(isoDate: string): number {
  const match = DAY_KEY.exec(isoDate);
  // Callers only pass days that already matched DAY_KEY.
  /* v8 ignore next */
  if (!match) return 0;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/**
 * One day on the card. Japanese is `11/20(金)`. English is `11/20 (Fri)`.
 *
 * @param isoDate - `yyyy-MM-dd`.
 * @param locale - Card language.
 * @returns The short label, or an empty string when the day is not a date.
 */
function formatOgDay(isoDate: string, locale: Locale): string {
  const match = DAY_KEY.exec(isoDate);
  // Callers only pass days that already matched DAY_KEY.
  /* v8 ignore next */
  if (!match) return "";
  const month = Number(match[2]);
  const day = Number(match[3]);
  const week = weekdayIndex(isoDate);
  if (locale === "ja") return `${month}/${day}(${JA_WEEK[week]})`;
  if (locale === "ko") return `${month}/${day}(${KO_WEEK[week]})`;
  return `${month}/${day} (${EN_WEEK[week]})`;
}

/**
 * First-to-last candidate span for the card.
 *
 * A single day stays one label. A span uses `〜` in Japanese and an en dash
 * in English. No days means the card omits the line.
 *
 * @param event - Slot columns. Names are not read.
 * @param locale - Card language.
 * @returns The span, or null when the event has no readable days.
 * @example
 * ```ts
 * formatEventOgPeriod(event, "ja"); // "11/20(金)〜11/27(金)"
 * ```
 */
export function formatEventOgPeriod(event: EventOgSource, locale: Locale): string | null {
  const dates = eventOgDates(event);
  if (dates.length === 0) return null;
  const first = formatOgDay(dates[0], locale);
  const last = formatOgDay(dates[dates.length - 1], locale);
  // formatOgDay returns a label for every day eventOgDates kept.
  /* v8 ignore next */
  if (!first) return null;
  if (dates.length === 1 || first === last) return first;
  if (locale === "ja") return `${first}〜${last}`;
  if (locale === "ko") return `${first}~${last}`;
  return `${first} – ${last}`;
}

/**
 * Title as painted, capped so two lines still fit 1200×630.
 *
 * Control characters and emoji are dropped. Emoji would make `next/og`
 * fetch a CDN font, and a failed fetch must not take down the card.
 *
 * @param title - Stored event title.
 * @param locale - Fallback brand when the title is empty.
 * @returns Text and the font size in pixels.
 * @example
 * ```ts
 * eventOgTitleLayout("忘年会", "ja");
 * ```
 */
export function eventOgTitleLayout(
  title: string | null | undefined,
  locale: Locale,
): { text: string; fontSize: number } {
  const cleaned = (title ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  const text = cleaned || EVENT_OG_BRAND[locale];
  const chars = [...text];
  // Short names stay large. Longer names shrink, then ellipsize.
  if (chars.length <= 16) return { text, fontSize: 68 };
  if (chars.length <= 32) return { text, fontSize: 52 };
  if (chars.length <= 48) return { text, fontSize: 44 };
  return { text: `${chars.slice(0, 47).join("")}…`, fontSize: 44 };
}

/**
 * `og:image:alt` for a loaded event. The common card keeps its own alt.
 *
 * @param title - Stored title. Empty becomes the brand name.
 * @param period - Span from {@link formatEventOgPeriod}, if any.
 * @param locale - Card language.
 * @returns Alt text that names the event and the action.
 * @example
 * ```ts
 * eventOgAlt("忘年会", "11/20(金)〜11/27(金)", "ja");
 * ```
 */
export function eventOgAlt(
  title: string | null | undefined,
  period: string | null,
  locale: Locale,
): string {
  const name = title?.trim() || EVENT_OG_BRAND[locale];
  const cta = EVENT_OG_CTA[locale];
  if (!period) return `${name} — ${cta}`;
  // Japanese sentences close with `。`. English keeps a period and a space.
  if (locale === "ja") return `${name} — ${period}。${cta}`;
  if (locale === "ko") return `${name} — ${period}. ${cta}`;
  return `${name} — ${period}. ${cta}`;
}

/**
 * Cache-buster for unfurl bots that pin an image URL.
 *
 * The hash covers the title and the candidate days. An edit that changes
 * either one changes `?v=`, so the next HTML fetch is a new image URL.
 * Answer contents are not part of the hash.
 *
 * @param event - Title and slot columns.
 * @returns A short base-36 hash.
 * @example
 * ```ts
 * eventOgVersion({ title: "忘年会" });
 * ```
 */
export function eventOgVersion(event: EventOgSource): string {
  const title = event.title?.trim() ?? "";
  const dates = eventOgDates(event).join(",");
  let hash = 5381;
  const basis = `${title}\n${dates}`;
  for (let i = 0; i < basis.length; i++) {
    hash = ((hash << 5) + hash + basis.charCodeAt(i)) & 0xffffffff;
  }
  return (hash >>> 0).toString(36);
}

/**
 * Social image for one event route.
 *
 * Invite pages with a loaded event point at the generated card. A missing
 * event, a failed load (`null`), and results / created / edit stay on the
 * locale's common PNG.
 *
 * @param event - Loaded row, a title-only stub, or null.
 * @param path - Canonical path, query allowed and ignored.
 * @returns The 1200×630 descriptor for Open Graph and Twitter.
 * @example
 * ```ts
 * eventPageOgImage(event, "/e/abc");
 * ```
 */
export function eventPageOgImage(event: EventOgSource | null, path: string): EventOgImage {
  const locale = localeFromPathname(path);
  const id = event ? eventIdFromSharePath(path) : null;
  // Other event screens, and invites we could not load, keep the shared art.
  if (!event || !id) {
    if (locale === "en") {
      return {
        url: EN_OG_IMAGE_PATH,
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT,
        alt: EN_OG_IMAGE_ALT,
      };
    }
    if (locale === "ko") {
      return {
        url: KO_OG_IMAGE_PATH,
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT,
        alt: KO_OG_IMAGE_ALT,
      };
    }
    return {
      url: OG_IMAGE_PATH,
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      alt: OG_IMAGE_ALT,
    };
  }

  const period = formatEventOgPeriod(event, locale);
  const version = eventOgVersion(event);
  return {
    url: `${eventOgImagePath(id, locale)}?v=${version}`,
    width: OG_IMAGE_WIDTH,
    height: OG_IMAGE_HEIGHT,
    alt: eventOgAlt(event.title, period, locale),
  };
}
