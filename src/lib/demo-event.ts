import type { SlotAnswers } from "@/lib/availability";
import { formatLocalizedDateShort } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/messages";
import { createTemplatePath } from "@/lib/i18n/paths";
import { homeSeason } from "@/lib/home-season";
import { datesForPlan, resolveOccasionTemplate, zonedCalendarDay } from "@/lib/occasions/dates";
import {
  computeOverlap,
  formatClockMinutes,
  generateSlotKeys,
  getBestSlots,
  hoursFromMinuteWindow,
  type SlotOverlap,
} from "@/lib/slots";

/** Occasion whose create-form prefill the demo CTA reuses. */
export const DEMO_TEMPLATE_ID = "bonenkai";

/** Three evenings fit the answer grid on a 390px screen. */
const DEMO_DAY_LIMIT = 3;

/**
 * Instant the visual suite freezes `Date` to.
 *
 * Home pages are generated at `next build`. A bare `new Date()` would write
 * that day's demo evenings into the HTML, and the next day's visual run
 * would fail. The visual build sets `E2E_FREEZE_TIME=1`. Production leaves
 * it unset.
 */
const VISUAL_HOME_ISO = "2026-11-15T00:00:00.000Z";

const DEMO_TITLES: Record<Locale, string> = {
  ja: "忘年会",
  en: "Team dinner",
  ko: "송년회",
};

const DEMO_NEW_YEAR_TITLES: Record<Locale, string> = {
  ja: "新年会",
  en: "New Year party",
  ko: "신년회",
};

/**
 * Sample title for the demo and the home preview.
 *
 * {@link buildDemoFixture} and {@link demoCreateHref} call this. Dates stay
 * on the year-end template, which already falls forward to January Fridays.
 * The name follows {@link homeSeason} so a January grid is not labeled 忘年会.
 *
 * @param locale - Screen language.
 * @param now - Instant that picks the season. Visual builds freeze this to November.
 * @returns The title shown on `/demo` and the home figure.
 */
export function demoEventTitle(locale: Locale, now: Date): string {
  if (homeSeason(now, locale) === "new-year") return DEMO_NEW_YEAR_TITLES[locale];
  return DEMO_TITLES[locale];
}

const DEMO_ZONES: Record<Locale, string> = {
  ja: "Asia/Tokyo",
  en: "America/New_York",
  ko: "Asia/Seoul",
};

const DEMO_NAMES: Record<Locale, readonly string[]> = {
  ja: ["佐藤", "鈴木", "高橋"],
  en: ["Alex", "Jordan", "Sam"],
  ko: ["김민수", "이서연", "박지훈"],
};

export type DemoParticipant = {
  displayName: string;
  answers: SlotAnswers;
};

export type DemoFixture = {
  templateId: string;
  title: string;
  organizerTimezone: string;
  slotKeys: string[];
  slotDurationMinutes: number;
  participants: DemoParticipant[];
};

export type DemoResults = {
  responses: DemoParticipant[];
  overlaps: SlotOverlap[];
  bestSlots: SlotOverlap[];
};

/**
 * Sample event for the public answer-screen demo.
 *
 * The home page links here so a first visit can mark times before creating
 * anything. {@link DemoExperience} renders it. Dates and hours come from the
 * same {@link resolveOccasionTemplate} call the create form uses, so the
 * closing CTA opens a matching event. Nothing in this module touches the DB.
 *
 * @param locale - Japanese sample is 忘年会; English is a team dinner.
 * @param now - Clock used to pick upcoming evenings.
 * @returns Slot keys plus three fictional answers already filled in.
 * @example
 * ```ts
 * buildDemoFixture("ja", new Date("2026-10-20T12:00:00Z"));
 * ```
 */
export function buildDemoFixture(locale: Locale, now: Date): DemoFixture {
  const organizerTimezone = DEMO_ZONES[locale];
  const template = resolveOccasionTemplate(DEMO_TEMPLATE_ID, locale, now, organizerTimezone);
  // bonenkai always resolves with days and hours, so the weeknight fallback never runs.
  /* v8 ignore next 4 */
  const days = (template?.specificDays ?? fallbackDays(now, organizerTimezone)).slice(
    0,
    DEMO_DAY_LIMIT,
  );
  /* v8 ignore next 3 */
  const timeStartMinutes = template?.timeStartMinutes ?? 18 * 60;
  const timeEndMinutes = template?.timeEndMinutes ?? 21 * 60;
  const slotDurationMinutes = template?.slotDurationMinutes ?? 60;
  const hours = hoursFromMinuteWindow(timeStartMinutes, timeEndMinutes);
  const slotKeys = generateSlotKeys({
    organizerTimezone,
    dateMode: "specific",
    specificDays: JSON.stringify(days),
    timeStart: hours.timeStart,
    timeEnd: hours.timeEnd,
    timeStartMinutes,
    timeEndMinutes,
    slotDurationMinutes,
  });

  return {
    templateId: DEMO_TEMPLATE_ID,
    title: demoEventTitle(locale, now),
    organizerTimezone,
    slotKeys,
    slotDurationMinutes,
    participants: demoParticipants(locale, slotKeys),
  };
}

/**
 * Create-form URL for the demo's closing button.
 *
 * Keeps `?template=` so {@link parseCreatePrefill} fills the real form.
 * English adds `title` because that query wins over the catalog name and
 * the sample is a team dinner, not the holiday-party label. From December 21
 * the Japanese form also needs `title`, because the catalog name is still 忘年会.
 *
 * @param locale - Which create URL to build.
 * @param now - Instant that picks the sample title. Defaults to the current clock.
 * @returns Path plus the prefill query.
 * @example
 * ```ts
 * demoCreateHref("ja", new Date("2026-10-20T12:00:00Z"));
 * ```
 */
export function demoCreateHref(locale: Locale, now = new Date()): string {
  const base = createTemplatePath(locale, DEMO_TEMPLATE_ID);
  const title = demoEventTitle(locale, now);
  // The catalog title follows the year-end template. Pass the sample name when it differs.
  if (locale !== "ja" || title !== DEMO_TITLES.ja) {
    return `${base}&title=${encodeURIComponent(title)}`;
  }
  return base;
}

/**
 * Heatmap inputs after the visitor submits on the demo.
 *
 * Called from {@link DemoExperience} only. The fictional rows stay first so
 * the visitor's name is last on the person table. No request is made.
 *
 * @param fixture - {@link buildDemoFixture} output.
 * @param visitor - Name and yes/maybe map from the answer form.
 * @returns Overlaps and the top slots, including the visitor.
 * @example
 * ```ts
 * demoResults(fixture, { displayName: "田中", answers: { "2026-12-04T20:00": "yes" } });
 * ```
 */
export function demoResults(
  fixture: DemoFixture,
  visitor: DemoParticipant,
): DemoResults {
  const responses = [...fixture.participants, visitor];
  const overlaps = computeOverlap(fixture.slotKeys, responses, fixture.organizerTimezone);
  return {
    responses,
    overlaps,
    bestSlots: getBestSlots(overlaps, 5),
  };
}

/**
 * Three fictional guests whose overlap is obvious before the visitor joins.
 *
 * The second slot of the first evening is yes for every guest, so Best times
 * has a clear winner that the visitor can join.
 *
 * @param locale - Picks the display names.
 * @param slotKeys - Organizer keys from {@link buildDemoFixture}.
 * @returns One answer map per guest, in table order.
 */
function demoParticipants(locale: Locale, slotKeys: string[]): DemoParticipant[] {
  const names = DEMO_NAMES[locale];
  const maps = paintGuestAnswers(slotKeys);
  return names.map((displayName, index) => ({
    displayName,
    // Three guests and three maps. The index is never missing.
    /* v8 ignore next */
    answers: maps[index] ?? {},
  }));
}

/**
 * Yes/maybe marks keyed by day index and slot index within that day.
 *
 * Cells these guests never mark stay absent, which still counts as 不可.
 * Only a new visitor's untouched cells are stored as 未回答. A shorter
 * evening simply skips indexes that do not exist.
 *
 * @param slotKeys - Chronological organizer keys.
 * @returns Answer maps for guest 0, 1, and 2.
 */
function paintGuestAnswers(slotKeys: string[]): SlotAnswers[] {
  const days = groupSlotKeysByDate(slotKeys);
  const guests: SlotAnswers[] = [{}, {}, {}];

  const mark = (
    guest: number,
    dayIndex: number,
    slotIndex: number,
    state: "yes" | "maybe",
  ) => {
    const key = days[dayIndex]?.[slotIndex];
    // Marks only use hours the fixture actually generated.
    /* v8 ignore next */
    if (!key) return;
    guests[guest][key] = state;
  };

  // Guest 0 can make the first two hours of night one, and the first hour later.
  mark(0, 0, 0, "yes");
  mark(0, 0, 1, "yes");
  mark(0, 1, 0, "yes");
  mark(0, 2, 0, "maybe");

  // Guest 1 shares the popular hour and one later evening.
  mark(1, 0, 1, "yes");
  mark(1, 1, 0, "maybe");
  mark(1, 1, 1, "yes");

  // Guest 2 is only "maybe" on the first hour, and yes on the popular hour.
  mark(2, 0, 0, "maybe");
  mark(2, 0, 1, "yes");
  mark(2, 1, 0, "yes");
  mark(2, 2, 1, "yes");

  return guests;
}

/**
 * Split chronological slot keys into one list per calendar day.
 *
 * @param slotKeys - `YYYY-MM-DDTHH:mm` keys.
 * @returns Days in the same order as the grid columns.
 */
function groupSlotKeysByDate(slotKeys: string[]): string[][] {
  const groups: string[][] = [];
  let currentDate = "";
  for (const key of slotKeys) {
    const date = key.slice(0, 10);
    if (date !== currentDate) {
      currentDate = date;
      groups.push([]);
    }
    groups[groups.length - 1]?.push(key);
  }
  return groups;
}

/**
 * Weeknight fallback when the catalog template cannot be resolved.
 *
 * @param now - Clock passed to {@link buildDemoFixture}.
 * @param timeZone - Organizer zone whose calendar "today" uses.
 * @returns Three upcoming weekday dates.
 */
// bonenkai always resolves, so this weeknight fallback is never called.
/* v8 ignore next 6 */
function fallbackDays(now: Date, timeZone: string): string[] {
  return datesForPlan(
    { kind: "next-dows", dows: [1, 2, 3, 4, 5], count: DEMO_DAY_LIMIT },
    zonedCalendarDay(now, timeZone),
  );
}

/**
 * Compact day for the home preview, such as `12/25` or `Dec 25`.
 *
 * {@link landingDemoPreview} calls this so the figure matches `/demo`
 * without a weekday that would wrap the small card.
 *
 * @param iso - `yyyy-MM-dd` from the demo fixture.
 * @param locale - Screen language.
 * @returns A short calendar day.
 */
function previewDay(iso: string, locale: Locale): string {
  const short = formatLocalizedDateShort(iso, locale);
  // Short labels are `12/25 (金)` or `12/25 (Fri)`. The preview keeps the date.
  return short.replace(/\s*\([^)]*\)\s*$/, "");
}

/**
 * Clock for the home preview overlap line.
 *
 * {@link landingDemoPreview} calls this. Tests also call it so a morning
 * hour still prints `a.m.` even though the demo evenings are after noon.
 * English keeps the old `2:00 p.m.` style. Japanese and Korean stay 24-hour.
 *
 * @param minutes - Minutes from midnight.
 * @param locale - Screen language.
 * @returns A clock a person can read.
 * @example
 * ```ts
 * previewClock(9 * 60, "en");
 * ```
 */
export function previewClock(minutes: number, locale: Locale): string {
  if (locale !== "en") return formatClockMinutes(minutes);
  const hour24 = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const suffix = hour24 >= 12 ? "p.m." : "a.m.";
  const hour12 = ((hour24 + 11) % 12) + 1;
  return `${hour12}:${minute.toString().padStart(2, "0")} ${suffix}`;
}

/**
 * Clock the home preview uses so it stays on the same evenings as `/demo`.
 *
 * The Japanese, English, and Korean home pages call this for the banner,
 * the chips, the footer, and {@link landingDemoPreview}. The visual build
 * sets `E2E_FREEZE_TIME=1`, so the screenshot keeps the November card and
 * 12/4–12/18. Production, `next dev`, and functional E2E leave the flag unset.
 *
 * @param now - Instant to keep when the visual flag is off. Tests pass a fixed date.
 * @returns The screenshot instant, or `now`.
 * @example
 * ```ts
 * demoPreviewNow(new Date("2026-12-20T03:00:00.000Z"));
 * ```
 */
export function demoPreviewNow(now = new Date()): Date {
  // Visual builds only. A production build does not set this variable.
  if (process.env.E2E_FREEZE_TIME === "1") return new Date(VISUAL_HOME_ISO);
  return now;
}

/**
 * Home "three steps" figure, using the same candidate days as `/demo`.
 *
 * The Japanese, English, and Korean home pages call this on the server
 * and pass the strings into {@link HomePage}. Hard-coded September dates
 * looked stale in December.
 *
 * @param locale - Screen language. Picks the demo zone and titles.
 * @param now - Instant used by {@link buildDemoFixture}.
 * @returns Title, date range, and the overlapping hour.
 * @example
 * ```ts
 * landingDemoPreview("ja", new Date("2026-12-20T03:00:00.000Z"));
 * ```
 */
export function landingDemoPreview(
  locale: Locale,
  now: Date,
): { title: string; when: string; overlap: string } {
  const fixture = buildDemoFixture(locale, now);
  const days = [...new Set(fixture.slotKeys.map((key) => key.slice(0, 10)))];
  const first = days[0];
  const last = days[days.length - 1];
  const startKey = fixture.slotKeys[0];
  // bonenkai always writes three evenings, so these keys are never missing.
  /* v8 ignore next 3 */
  if (!first || !last || !startKey) {
    throw new Error("demo fixture has no slots");
  }
  const startMinutes = Number(startKey.slice(11, 13)) * 60 + Number(startKey.slice(14, 16));
  const firstDaySlots = fixture.slotKeys.filter((key) => key.startsWith(first)).length;
  const endMinutes = startMinutes + fixture.slotDurationMinutes * firstDaySlots;
  // Guests all mark the second hour of the first evening.
  // bonenkai always writes three hours, so the second key is never missing.
  /* v8 ignore next */
  const popular = fixture.slotKeys.find((key) => key.startsWith(first) && key !== startKey) ?? startKey;
  const popularMinutes = Number(popular.slice(11, 13)) * 60 + Number(popular.slice(14, 16));
  const when = `${previewDay(first, locale)}–${previewDay(last, locale)} · ${formatClockMinutes(startMinutes)}–${formatClockMinutes(endMinutes)}`;
  const day = previewDay(first, locale);
  const clock = previewClock(popularMinutes, locale);
  const overlap =
    locale === "ja"
      ? `3名が ${day} ${clock} に参加可能`
      : locale === "ko"
        ? `3명이 ${day} ${clock}에 됩니다`
        : `3 people can make ${day} at ${clock}`;
  return { title: fixture.title, when, overlap };
}
