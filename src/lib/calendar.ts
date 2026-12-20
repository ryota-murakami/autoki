import { enUS, ja, ko } from "date-fns/locale";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import type { Locale } from "@/lib/i18n/messages";
import { parseSlotKey, timezoneOptionLabel } from "@/lib/slots";

const DEFAULT_SITE_ORIGIN = "https://autoki.app";

/**
 * Turn an organizer slot into a UTC start and end.
 *
 * Slot keys are wall-clock times in the organizer zone, including legacy
 * `YYYY-MM-DDTHH` hours. Google Calendar and .ics both consume the UTC
 * instants this returns, so a Tokyo evening does not shift when the
 * viewer's zone changes. Called by the results buttons and
 * `GET /api/events/[id]/ics`.
 *
 * @param slotKey - Organizer key (`YYYY-MM-DDTHH` or `YYYY-MM-DDTHH:mm`).
 * @param organizerTimezone - IANA zone the key was written in.
 * @param durationMinutes - Length of the hold. Non-positive values become 60.
 * @returns UTC `start` inclusive and `end` exclusive.
 * @throws When the zone or the slot key cannot be parsed.
 * @example
 * ```ts
 * slotIntervalUtc("2026-10-28T18:00", "Asia/Tokyo", 60);
 * ```
 */
export function slotIntervalUtc(
  slotKey: string,
  organizerTimezone: string,
  durationMinutes: number,
): { start: Date; end: Date } {
  if (!isValidTimeZone(organizerTimezone)) {
    throw new Error("invalid_timezone");
  }

  const { date, hour, minute } = parseSlotKey(slotKey);
  // Legacy `T09` and new `T09:00` share one instant.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(hour) || Number.isNaN(minute)) {
    throw new Error("invalid_slot");
  }

  const minutes =
    Number.isFinite(durationMinutes) && durationMinutes > 0 ? durationMinutes : 60;
  const start = fromZonedTime(
    `${date}T${pad2(hour)}:${pad2(minute)}:00`,
    organizerTimezone,
  );
  if (Number.isNaN(start.getTime())) {
    throw new Error("invalid_slot");
  }

  return {
    start,
    end: new Date(start.getTime() + minutes * 60_000),
  };
}

/**
 * Google Calendar template URL for one slot.
 *
 * `dates` is UTC (`YYYYMMDDTHHMMSSZ/...`) and `ctz` is the zone the editor
 * should open in. The results and participant pages call this for
 * 「Googleカレンダーに追加」. Details always include the event page URL.
 *
 * @param input - Title, description, UTC range, and display zone.
 * @returns `https://calendar.google.com/calendar/render?...`
 * @example
 * ```ts
 * googleCalendarUrl({
 *   title: "定例",
 *   details: "https://autoki.app/e/abc",
 *   start,
 *   end,
 *   timeZone: "Asia/Tokyo",
 * });
 * ```
 */
export function googleCalendarUrl(input: {
  title: string;
  details: string;
  start: Date;
  end: Date;
  timeZone: string;
}): string {
  const url = new URL("https://calendar.google.com/calendar/render");
  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", input.title);
  // Both halves end in Z so Google treats the pair as a UTC range.
  url.searchParams.set(
    "dates",
    `${formatUtcStamp(input.start)}/${formatUtcStamp(input.end)}`,
  );
  url.searchParams.set("details", input.details);
  url.searchParams.set("ctz", isValidTimeZone(input.timeZone) ? input.timeZone : "UTC");
  return url.toString();
}

/**
 * One VEVENT as a CRLF `.ics` document.
 *
 * DTSTART and DTEND are UTC so Apple Calendar and Outlook keep the same
 * instant as {@link slotIntervalUtc}. The ics route and the demo download
 * both call this.
 *
 * @param input - UID, title, description, link, and UTC range.
 * @returns A full `VCALENDAR` body ending in CRLF.
 * @example
 * ```ts
 * buildIcsEvent({ uid: "abc-2026-10-28T18:00@autoki.app", title: "定例", details: "", eventUrl: "https://autoki.app/e/abc", start, end });
 * ```
 */
export function buildIcsEvent(input: {
  uid: string;
  title: string;
  details: string;
  eventUrl: string;
  start: Date;
  end: Date;
  now?: Date;
}): string {
  const stamp = formatUtcStamp(input.now ?? new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Autoki//autoki.app//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${input.uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${formatUtcStamp(input.start)}`,
    `DTEND:${formatUtcStamp(input.end)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `DESCRIPTION:${escapeIcsText(input.details)}`,
    `URL:${input.eventUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}

/**
 * Sentence stored in the calendar description, with the event link.
 *
 * Google `details` and the `.ics` DESCRIPTION both use this so the two
 * exports name the same page. The buttons pass the locale the visitor is
 * reading.
 *
 * @param eventUrl - Absolute `/e/[id]` or `/en/e/[id]` URL.
 * @param locale - UI language.
 * @returns Plain text. A blank URL omits the second line.
 * @example
 * ```ts
 * calendarDetails("https://autoki.app/e/abc", "ja");
 * ```
 */
export function calendarDetails(eventUrl: string, locale: Locale): string {
  const lead =
    locale === "ja"
      ? "あうときで調整した予定です。"
      : locale === "ko"
        ? "Autoki에서 정한 일정입니다."
        : "Scheduled with Autoki.";
  if (!eventUrl) return lead;
  return `${lead}\n${eventUrl}`;
}

/**
 * Short zone name such as "日本標準時" or "Eastern Time".
 *
 * Recommended-slot and confirmed-time labels call this so the row does not
 * end in a raw IANA id. `longGeneric` stays stable across daylight saving.
 *
 * @param timeZone - IANA zone the clock is shown in.
 * @param at - Instant used to pick the name.
 * @param locale - UI language.
 * @returns A localized zone name, or the IANA id when Intl has no name.
 * @example
 * ```ts
 * friendlyTimeZoneLabel("Asia/Tokyo", new Date("2026-10-27T01:00:00Z"), "ja");
 * ```
 */
export function friendlyTimeZoneLabel(timeZone: string, at: Date, locale: Locale): string {
  const language = locale === "ja" ? "ja" : locale === "ko" ? "ko" : "en";
  for (const timeZoneName of ["longGeneric", "long", "short"] as const) {
    try {
      const name = new Intl.DateTimeFormat(language, { timeZone, timeZoneName })
        .formatToParts(at)
        .find((part) => part.type === "timeZoneName")?.value;
      if (name && name !== timeZone) return name;
    } catch {
      // The next style may still be supported. An invalid zone falls through.
    }
  }
  return timeZone;
}

/**
 * Zone name on a recommended or confirmed row.
 *
 * {@link formatSlotRange} calls this so the results page uses the same
 * `東京 (JST)` label as the answer-grid legend. A zone that is not in the
 * city list keeps {@link friendlyTimeZoneLabel}, so Indianapolis stays
 * "Eastern Time" instead of a raw IANA id.
 *
 * @param timeZone - IANA zone the clock is shown in.
 * @param at - Instant used when the city list has no name.
 * @param locale - UI language.
 * @returns A label a person can read.
 */
function slotZoneLabel(timeZone: string, at: Date, locale: Locale): string {
  const option = timezoneOptionLabel(timeZone, locale);
  // Unknown zones come back as the IANA id. The Intl name is still readable.
  if (option === timeZone) return friendlyTimeZoneLabel(timeZone, at, locale);
  return option;
}

/**
 * Viewer label for one hold, in the UI language, including the zone label.
 *
 * The confirmed banner and each recommended row call this so the text matches
 * the rest of the calendar (`10月27日(火)`, `Tue, Oct 27`) instead of an ISO day.
 * A hold that passes midnight in the viewer zone keeps the end date.
 * The zone uses {@link slotZoneLabel}, the same `東京 (JST)` as the answer grid.
 *
 * @param slotKey - Organizer slot key.
 * @param organizerTimezone - Zone the key was written in.
 * @param viewerTimezone - Zone selected in "show times in". Invalid values fall back.
 * @param durationMinutes - Slot length passed to {@link slotIntervalUtc}.
 * @param locale - UI language. Japanese is 24-hour; English uses AM/PM.
 * @returns Localized range plus the zone label.
 * @example
 * ```ts
 * formatSlotRange("2026-10-28T23:30", "Asia/Tokyo", "Asia/Tokyo", 60, "ja");
 * ```
 */
export function formatSlotRange(
  slotKey: string,
  organizerTimezone: string,
  viewerTimezone: string,
  durationMinutes: number,
  locale: Locale,
): string {
  const zone = isValidTimeZone(viewerTimezone) ? viewerTimezone : organizerTimezone;
  const { start, end } = slotIntervalUtc(slotKey, organizerTimezone, durationMinutes);
  const startDay = formatInTimeZone(start, zone, "yyyy-MM-dd");
  const endDay = formatInTimeZone(end, zone, "yyyy-MM-dd");
  const sameDay = startDay === endDay;
  const zoneLabel = slotZoneLabel(zone, start, locale);

  if (locale === "ja") {
    const startLabel = formatInTimeZone(start, zone, "M月d日(E) H:mm", { locale: ja });
    const endLabel = sameDay
      ? formatInTimeZone(end, zone, "H:mm", { locale: ja })
      : formatInTimeZone(end, zone, "M月d日(E) H:mm", { locale: ja });
    return `${startLabel}–${endLabel} (${zoneLabel})`;
  }

  if (locale === "ko") {
    const startLabel = formatInTimeZone(start, zone, "M월 d일 (E) HH:mm", { locale: ko });
    const endLabel = sameDay
      ? formatInTimeZone(end, zone, "HH:mm", { locale: ko })
      : formatInTimeZone(end, zone, "M월 d일 (E) HH:mm", { locale: ko });
    return `${startLabel}–${endLabel} (${zoneLabel})`;
  }

  const startDate = formatInTimeZone(start, zone, "EEE, MMM d", { locale: enUS });
  const endDate = formatInTimeZone(end, zone, "EEE, MMM d", { locale: enUS });
  const startClock = formatInTimeZone(start, zone, "h:mm", { locale: enUS });
  const endClock = formatInTimeZone(end, zone, "h:mm", { locale: enUS });
  const startPeriod = formatInTimeZone(start, zone, "a", { locale: enUS });
  const endPeriod = formatInTimeZone(end, zone, "a", { locale: enUS });
  // Same meridiem reads "9:00–10:00 AM"; a range that crosses noon names both.
  if (sameDay && startPeriod === endPeriod) {
    return `${startDate}, ${startClock}–${endClock} ${endPeriod} (${zoneLabel})`;
  }
  if (sameDay) {
    return `${startDate}, ${startClock} ${startPeriod}–${endClock} ${endPeriod} (${zoneLabel})`;
  }
  return `${startDate}, ${startClock} ${startPeriod}–${endDate}, ${endClock} ${endPeriod} (${zoneLabel})`;
}

/**
 * Fields stored on a `calendar_add` event.
 *
 * {@link CalendarAddActions} sends this for the Google Calendar link and
 * the demo `.ics` button. The real `.ics` download route records the same
 * shape itself, so a file save still counts when the click beacon is cancelled.
 *
 * @param kind - `google` for the Calendar link, `ics` for a file download.
 * @param eventId - Public event id. Omitted for the unsaved demo.
 * @param slotKey - Organizer slot the hold uses.
 * @returns Flat metadata the summary does not need to interpret.
 * @example
 * ```ts
 * calendarAddMetadata({ kind: "google", eventId: "abc", slotKey: "2026-10-28T18:00" });
 * ```
 */
export function calendarAddMetadata(input: {
  kind: "google" | "ics";
  eventId?: string | null;
  slotKey: string;
}): Record<string, string> {
  const metadata: Record<string, string> = {
    type: input.kind,
    slotKey: input.slotKey,
  };
  // The demo has no event row. Leave the id off rather than storing "null".
  if (input.eventId) metadata.eventId = input.eventId;
  return metadata;
}

/**
 * Same-origin `.ics` URL whose instants the server recomputes and checks.
 *
 * The download button calls this. Both `start` and `end` are UTC ISO strings
 * from {@link slotIntervalUtc}, so the query does not mix a zoneless slot key
 * with a UTC end.
 *
 * @param eventId - Public event id.
 * @param start - UTC start of the hold.
 * @param end - UTC end of the hold.
 * @param locale - Language of the description inside the file.
 * @returns Path plus query, with no organizer key.
 * @example
 * ```ts
 * icsDownloadPath("abc", start, end, "ja");
 * ```
 */
export function icsDownloadPath(
  eventId: string,
  start: Date,
  end: Date,
  locale: Locale,
): string {
  const params = new URLSearchParams({
    start: start.toISOString(),
    end: end.toISOString(),
    locale,
  });
  return `/api/events/${encodeURIComponent(eventId)}/ics?${params.toString()}`;
}

/**
 * Match an `.ics` `start` query to one organizer slot key.
 *
 * New calendar links pass the UTC start from {@link slotIntervalUtc}. Older
 * links passed the slot key itself. The download route calls this so both
 * still name the same hold.
 *
 * @param slotKeys - Keys this event actually offers.
 * @param organizerTimezone - Zone those keys were written in.
 * @param durationMinutes - Event slot length. Only the start instant is compared.
 * @param startParam - Raw `start` query value.
 * @returns The matching slot key, or null when the query is not one of these slots.
 * @example
 * ```ts
 * resolveIcsSlotKey(["2026-10-28T18:00"], "Asia/Tokyo", 60, "2026-10-28T09:00:00.000Z");
 * ```
 */
export function resolveIcsSlotKey(
  slotKeys: string[],
  organizerTimezone: string,
  durationMinutes: number,
  startParam: string,
): string | null {
  // Links saved before both params were UTC still send the organizer slot key.
  if (slotKeys.includes(startParam)) return startParam;

  const instant = new Date(startParam);
  if (Number.isNaN(instant.getTime())) return null;

  for (const key of slotKeys) {
    let range: { start: Date; end: Date };
    try {
      range = slotIntervalUtc(key, organizerTimezone, durationMinutes);
    } catch {
      continue;
    }
    if (range.start.getTime() === instant.getTime()) return key;
  }
  return null;
}

/**
 * True when `end` is omitted or is the same UTC instant as the slot's end.
 *
 * The ics route calls this so a client cannot stretch the file past the
 * event's duration. An empty param means "use the server end".
 *
 * @param expectedEnd - End from {@link slotIntervalUtc}.
 * @param endParam - Raw `end` query value, or null.
 * @returns Whether the download may proceed.
 * @example
 * ```ts
 * endQueryMatches(end, end.toISOString());
 * ```
 */
export function endQueryMatches(expectedEnd: Date, endParam: string | null): boolean {
  if (endParam == null || endParam === "") return true;
  const parsed = new Date(endParam);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getTime() === expectedEnd.getTime();
}

/**
 * Absolute event page URL for a calendar description.
 *
 * Buttons call this with {@link useWindowOrigin}. The server snapshot is
 * empty, so the first paint still points at autoki.app.
 *
 * @param origin - `window.location.origin`, or `""` during SSR.
 * @param path - Locale path such as `/e/abc`.
 * @returns Absolute URL without a query string.
 * @example
 * ```ts
 * absoluteEventUrl("", "/e/abc");
 * ```
 */
export function absoluteEventUrl(origin: string, path: string): string {
  const base = origin.replace(/\/+$/, "") || DEFAULT_SITE_ORIGIN;
  const pathname = path.startsWith("/") ? path : `/${path}`;
  return `${base}${pathname}`;
}

/**
 * Trigger a client-side `.ics` download when there is no event id.
 *
 * The demo results call this. Real events use {@link icsDownloadPath}
 * so the file is built on the server.
 *
 * @param filename - Download name, ASCII.
 * @param contents - Output of {@link buildIcsEvent}.
 * @example
 * ```ts
 * downloadIcsFile("autoki.ics", ics);
 * ```
 */
export function downloadIcsFile(filename: string, contents: string): void {
  const blob = new Blob([contents], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatUtcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\n|\r/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/**
 * Fold one logical ICS line at 75 octets, without splitting a code point.
 */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;

  for (const char of line) {
    const size = encoder.encode(char).length;
    // Continuation lines reserve one octet for the leading space.
    const max = chunks.length === 0 ? 75 : 74;
    if (current && currentBytes + size > max) {
      chunks.push(current);
      current = char;
      currentBytes = size;
    } else {
      current += char;
      currentBytes += size;
    }
  }
  if (current) chunks.push(current);
  return chunks.map((chunk, index) => (index === 0 ? chunk : ` ${chunk}`)).join("\r\n");
}

function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone) return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}
