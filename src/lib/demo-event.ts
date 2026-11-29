import type { Locale } from "@/lib/i18n/messages";
import type { SlotAnswers } from "@/lib/availability";
import { createTemplatePath } from "@/lib/i18n/paths";
import { datesForPlan, resolveOccasionTemplate, zonedCalendarDay } from "@/lib/occasions/dates";
import {
  computeOverlap,
  generateSlotKeys,
  getBestSlots,
  hoursFromMinuteWindow,
  type SlotOverlap,
} from "@/lib/slots";

/** Occasion whose create-form prefill the demo CTA reuses. */
export const DEMO_TEMPLATE_ID = "bonenkai";

/** Three evenings fit the answer grid on a 390px screen. */
const DEMO_DAY_LIMIT = 3;

const DEMO_TITLES: Record<Locale, string> = {
  ja: "忘年会",
  en: "Team dinner",
  ko: "송년회",
};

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
    title: DEMO_TITLES[locale],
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
 * the sample is a team dinner, not the holiday-party label.
 *
 * @param locale - Which create URL to build.
 * @returns Path plus the prefill query.
 * @example
 * ```ts
 * demoCreateHref("ja");
 * ```
 */
export function demoCreateHref(locale: Locale): string {
  const base = createTemplatePath(locale, DEMO_TEMPLATE_ID);
  // The catalog title is Japanese. English and Korean pass their own name.
  if (locale !== "ja") {
    return `${base}&title=${encodeURIComponent(DEMO_TITLES[locale])}`;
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
