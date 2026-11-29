import type { Locale } from "@/lib/i18n/messages";
import { createPath, meetingPlannerPath } from "@/lib/i18n/paths";
import { isSelectableTimeZone } from "@/lib/create-prefill";
import { CITIES, labelForZone } from "@/lib/time-diff/cities";
import { todayInTimeZone } from "@/lib/meeting-planner/time";

/** Fewest cities that still make a comparison. */
export const MIN_CITIES = 2;

/** Cap so the grid stays readable on a phone and the URL stays short. */
export const MAX_CITIES = 5;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Query keys copied forward when the planner rewrites `date` and `tz`. */
const PRESERVE_KEYS = ["utm_source", "utm_medium", "utm_campaign", "internal"] as const;

export type PlannerState = {
  date: string;
  timeZones: string[];
};

export type ZoneChoice = {
  timeZone: string;
  label: string;
};

/**
 * Cities the planner offers, one row per IANA zone.
 *
 * Los Angeles and San Francisco share a zone, so the label names both.
 * The select and the URL use the zone, which is what `?tz=` stores.
 *
 * @param locale - Which city names to show.
 * @returns Choices in catalog order.
 * @example
 * ```ts
 * zoneChoices("ja")[0]?.timeZone;
 * ```
 */
export function zoneChoices(locale: Locale): ZoneChoice[] {
  const groups = new Map<string, string[]>();
  for (const city of CITIES) {
    const name = locale === "en" ? city.nameEn : city.nameJa;
    const names = groups.get(city.timeZone) ?? [];
    names.push(name);
    groups.set(city.timeZone, names);
  }
  return [...groups.entries()].map(([timeZone, names]) => ({
    timeZone,
    label: names.join(" / "),
  }));
}

/**
 * Default cities when the URL does not name any.
 *
 * Japanese pages start from Tokyo. English pages start from New York.
 * London is on both so the first paint already crosses a daylight-saving zone.
 *
 * @param locale - Page language.
 * @returns Two to five IANA zones, anchor first.
 * @example
 * ```ts
 * defaultZones("en");
 * ```
 */
export function defaultZones(locale: Locale): string[] {
  if (locale === "en") {
    return ["America/New_York", "Europe/London", "Asia/Tokyo"];
  }
  return ["Asia/Tokyo", "America/New_York", "Europe/London"];
}

/**
 * Parsed planner URL, with defaults filled in for anything invalid.
 *
 * The page calls this while rendering. A bad zone or an impossible date
 * is dropped so a shared link cannot throw during render.
 *
 * @param search - Query string with or without `?`.
 * @param locale - Which default cities to use.
 * @param now - Instant used for "today" in the anchor zone.
 * @returns A date and 2–5 zones safe to pass to {@link buildMeetingGrid}.
 * @example
 * ```ts
 * parsePlannerSearch("?date=2026-10-27&tz=Asia/Tokyo,America/New_York", "ja", new Date());
 * ```
 */
export function parsePlannerSearch(search: string, locale: Locale, now: Date = new Date()): PlannerState {
  const fallbackZones = defaultZones(locale);
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const listed = fallbackZones[0];
  // defaultZones always returns three cities, so the Tokyo stand-in never runs.
  /* v8 ignore next */
  const anchorZone = listed ?? "Asia/Tokyo";
  const date = normalizeDate(params.get("date")) ?? todayInTimeZone(anchorZone, now);
  const timeZones = normalizeZones(params.get("tz")) ?? fallbackZones;
  return { date, timeZones };
}

/**
 * Flatten Next.js `searchParams` into one query string.
 *
 * Repeated keys keep the first value. The route page passes the result to
 * {@link parsePlannerSearch}.
 *
 * @param raw - `searchParams` after awaiting the page prop.
 * @returns A query string without `?`.
 * @example
 * ```ts
 * searchParamsToString({ date: "2026-10-27", tz: "Asia/Tokyo" });
 * ```
 */
export function searchParamsToString(
  raw: Record<string, string | string[] | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") params.set(key, value);
    else if (value?.[0]) params.set(key, value[0]);
  }
  return params.toString();
}

/**
 * Planner URL for a date and zone list, keeping campaign and internal flags.
 *
 * The tool calls this on every control change. `utm_*` and `internal` stay
 * so a visit that should be excluded from analytics is not rewritten into
 * a public page view.
 *
 * @param path - `/jisa/keisan` or `/en/meeting-planner`.
 * @param state - Date and zones to publish.
 * @param current - The query already on the page.
 * @returns Path plus query.
 * @example
 * ```ts
 * plannerHref("/jisa/keisan", state, new URLSearchParams("internal=1"));
 * ```
 */
export function plannerHref(path: string, state: PlannerState, current: URLSearchParams): string {
  const next = new URLSearchParams();
  next.set("date", state.date);
  next.set("tz", state.timeZones.join(","));
  for (const key of PRESERVE_KEYS) {
    const value = current.get(key);
    if (value) next.set(key, value);
  }
  return `${path}?${next.toString()}`;
}

/**
 * Absolute planner link with the same utm pair as a copied event URL.
 *
 * The copy button calls this. `internal` is left off so a shared link is a
 * normal visit for the next person.
 *
 * @param origin - `window.location.origin`, or the production origin during SSR.
 * @param locale - Which planner path to use.
 * @param state - Date and zones being shared.
 * @returns Absolute URL.
 * @example
 * ```ts
 * plannerShareUrl("https://autoki.app", "ja", state);
 * ```
 */
export function plannerShareUrl(origin: string, locale: Locale, state: PlannerState): string {
  const params = new URLSearchParams();
  params.set("date", state.date);
  params.set("tz", state.timeZones.join(","));
  params.set("utm_source", "copy");
  params.set("utm_medium", "share");
  const base = (origin || "https://autoki.app").replace(/\/+$/, "");
  return `${base}${meetingPlannerPath(locale)}?${params.toString()}`;
}

/**
 * Planner URL with a city pair already selected.
 *
 * Pair articles link here so a visitor can add a third city without
 * retyping the two they were reading about.
 *
 * @param locale - Which planner path to use.
 * @param zoneA - First city's IANA zone. It anchors the date.
 * @param zoneB - Second city's IANA zone.
 * @returns Planner path plus `tz`.
 * @example
 * ```ts
 * plannerPairHref("en", "America/New_York", "Europe/London");
 * ```
 */
export function plannerPairHref(locale: Locale, zoneA: string, zoneB: string): string {
  const params = new URLSearchParams({ tz: `${zoneA},${zoneB}` });
  return `${meetingPlannerPath(locale)}?${params.toString()}`;
}

/**
 * Create-form link for the cities on the planner.
 *
 * Pair pages already pass `tz`, `with`, and `title`. This does the same for
 * the first two zones and adds the planner's utm pair. The create form has
 * no query for an arbitrary hour window, so the hours stay the form default,
 * which is the same 09:00–18:00 the grid highlights.
 *
 * @param locale - UI language.
 * @param timeZones - Zones on the grid, anchor first.
 * @returns `/create` or `/en/create` plus query.
 * @example
 * ```ts
 * plannerCreateHref("en", ["America/New_York", "Europe/London"]);
 * ```
 */
export function plannerCreateHref(locale: Locale, timeZones: string[]): string {
  const [first, second] = timeZones;
  const title = timeZones.map((zone) => labelForZone(zone, locale)).join(" × ");
  const params = new URLSearchParams();
  if (first) params.set("tz", first);
  if (second) params.set("with", second);
  if (title) params.set("title", title);
  params.set("utm_source", "planner");
  params.set("utm_medium", "planner_cta");
  return `${createPath(locale)}?${params.toString()}`;
}

/**
 * Replace one city, swapping when the new zone is already on the grid.
 *
 * The select calls this. A swap keeps both cities instead of silently
 * dropping one when two rows would share a zone.
 *
 * @param timeZones - Current list.
 * @param index - Row being changed.
 * @param nextZone - IANA zone from the select.
 * @returns A new list. The input is not mutated.
 * @example
 * ```ts
 * replaceZone(["Asia/Tokyo", "Europe/London"], 1, "America/New_York");
 * ```
 */
export function replaceZone(timeZones: string[], index: number, nextZone: string): string[] {
  if (!isSelectableTimeZone(nextZone)) return timeZones;
  const existing = timeZones.indexOf(nextZone);
  const copy = timeZones.slice();
  if (existing === -1) {
    copy[index] = nextZone;
    return copy;
  }
  if (existing === index) return timeZones;
  const current = copy[index];
  if (!current) return timeZones;
  copy[existing] = current;
  copy[index] = nextZone;
  return copy;
}

/**
 * Append the first catalog zone that is not already selected.
 *
 * The add button calls this and stops at {@link MAX_CITIES}.
 *
 * @param timeZones - Current list.
 * @returns The same list when it is full or every catalog zone is in use.
 * @example
 * ```ts
 * addZone(["Asia/Tokyo", "America/New_York"]);
 * ```
 */
export function addZone(timeZones: string[]): string[] {
  if (timeZones.length >= MAX_CITIES) return timeZones;
  const next = zoneChoices("en").find((choice) => !timeZones.includes(choice.timeZone));
  // More catalog zones exist than MAX_CITIES, so a shorter list always finds one.
  /* v8 ignore next */
  if (!next) return timeZones;
  return [...timeZones, next.timeZone];
}

/**
 * Drop one city unless only two would remain.
 *
 * @param timeZones - Current list.
 * @param index - Row to remove.
 * @returns A new list, or the original when removal would pass {@link MIN_CITIES}.
 * @example
 * ```ts
 * removeZone(["Asia/Tokyo", "Europe/London", "America/New_York"], 2);
 * ```
 */
export function removeZone(timeZones: string[], index: number): string[] {
  if (timeZones.length <= MIN_CITIES) return timeZones;
  return timeZones.filter((_, zoneIndex) => zoneIndex !== index);
}

function normalizeDate(value: string | null): string | null {
  if (!value) return null;
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100) return null;
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
    return null;
  }
  return value;
}

function normalizeZones(value: string | null): string[] | null {
  if (!value) return null;
  const zones: string[] = [];
  for (const part of value.split(",")) {
    const zone = part.trim();
    if (!zone || zones.includes(zone)) continue;
    if (!isSelectableTimeZone(zone)) continue;
    zones.push(zone);
    if (zones.length === MAX_CITIES) break;
  }
  if (zones.length < MIN_CITIES) return null;
  return zones;
}
