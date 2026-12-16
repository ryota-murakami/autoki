import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseCreatePrefill } from "@/lib/create-prefill";
import { occasionCopy } from "@/lib/occasions/copy";
import { datesForPlan, resolveOccasionTemplate, zonedCalendarDay } from "@/lib/occasions/dates";
import { OCCASIONS } from "@/lib/occasions/meta";

const noon = new Date("2026-10-20T12:00:00Z");

describe("resolveOccasionTemplate", () => {
  it("fills a December Friday evening for 忘年会 while October is still the season", () => {
    // Arrange
    const today = zonedCalendarDay(noon, "Asia/Tokyo");

    // Act
    const template = resolveOccasionTemplate("bonenkai", "ja", noon, "Asia/Tokyo");

    // Assert
    assert.equal(formatDay(today), "2026-10-20");
    assert.ok(template);
    assert.equal(template.formTitle, "忘年会");
    assert.equal(template.dateMode, "specific");
    assert.deepEqual(template.specificDays, ["2026-12-04", "2026-12-11", "2026-12-18"]);
    assert.equal(template.timeStartMinutes, 19 * 60);
    assert.equal(template.timeEndMinutes, 22 * 60);
  });

  it("fills weekday working hours for a team meeting and leaves a blank create URL alone", () => {
    // Arrange / Act
    const template = resolveOccasionTemplate("meeting", "en", noon, "America/New_York");
    const blank = parseCreatePrefill("");
    const named = parseCreatePrefill("?template=meeting&title=Custom");
    const junk = parseCreatePrefill("?template=not-a-real-plan");

    // Assert
    assert.ok(template);
    assert.equal(template.formTitle, "Team meeting");
    assert.deepEqual(template.specificDays, [
      "2026-10-20",
      "2026-10-21",
      "2026-10-22",
      "2026-10-23",
      "2026-10-26",
    ]);
    assert.equal(template.timeStartMinutes, 9 * 60);
    assert.equal(template.timeEndMinutes, 17 * 60);
    assert.equal(blank.template, null);
    assert.equal(blank.title, null);
    assert.equal(named.template, "meeting");
    assert.equal(named.title, "Custom");
    assert.equal(junk.template, null);
  });

  it("fills the Korean 송년회 title on the same December Fridays as 忘年会", () => {
    // Arrange / Act
    const template = resolveOccasionTemplate("bonenkai", "ko", noon, "Asia/Seoul");
    const joint = resolveOccasionTemplate("hanil", "ko", noon, "Asia/Seoul");

    // Assert — 2026-10-20 is a Tuesday, so the next December Fridays are the 4th, 11th, and 18th.
    assert.ok(template);
    assert.equal(template.formTitle, "송년회");
    assert.deepEqual(template.specificDays, ["2026-12-04", "2026-12-11", "2026-12-18"]);
    assert.equal(template.timeStartMinutes, 19 * 60);
    assert.equal(template.timeEndMinutes, 22 * 60);
    assert.ok(joint);
    assert.equal(joint.formTitle, "한일 모임");
    assert.equal(joint.timeStartMinutes, 19 * 60);
  });

  it("keeps Korean copy only on occasions that have a Korean page", () => {
    // Arrange / Act / Assert
    for (const occasion of OCCASIONS) {
      const copy = occasionCopy(occasion.id, "ko");
      if (occasion.ko) {
        assert.ok(copy, occasion.id);
        assert.equal(copy.h1.length > 0, true);
        assert.equal(copy.cta, "이 내용으로 만들기");
      } else {
        assert.equal(copy, null, occasion.id);
      }
    }
  });

  it("fills early-December weekends for クリスマス会 and December 29–January 3 for 帰省中の集まり", () => {
    // Arrange
    const october = noon;
    const afterChristmas = new Date("2026-12-21T12:00:00Z");
    const obon = new Date("2026-08-10T12:00:00Z");

    // Act
    const christmas = resolveOccasionTemplate("christmas", "ja", october, "Asia/Tokyo");
    const kisei = resolveOccasionTemplate("kisei", "ja", october, "Asia/Tokyo");
    const laterChristmas = resolveOccasionTemplate("christmas", "ja", afterChristmas, "Asia/Tokyo");
    const summerVisit = resolveOccasionTemplate("kisei", "ja", obon, "Asia/Tokyo");

    // Assert — 2026-10-20 is a Tuesday, so the first December weekends are the 5th, 6th, 12th, and 13th.
    assert.ok(christmas);
    assert.equal(christmas.formTitle, "クリスマス会");
    assert.deepEqual(christmas.specificDays, [
      "2026-12-05",
      "2026-12-06",
      "2026-12-12",
      "2026-12-13",
    ]);
    assert.equal(christmas.timeStartMinutes, 14 * 60);
    assert.equal(christmas.timeEndMinutes, 18 * 60);
    assert.ok(kisei);
    assert.equal(kisei.formTitle, "帰省中の集まり");
    assert.deepEqual(kisei.specificDays, [
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    assert.equal(kisei.timeStartMinutes, 18 * 60);
    assert.equal(kisei.timeEndMinutes, 21 * 60);
    // December 21 is past the party window, so the form offers the next weekends.
    assert.ok(laterChristmas);
    assert.deepEqual(laterChristmas.specificDays, [
      "2026-12-26",
      "2026-12-27",
      "2027-01-02",
      "2027-01-03",
    ]);
    // August 10 is outside the year-end horizon. Obon dates are changed on the form.
    assert.ok(summerVisit);
    assert.deepEqual(summerVisit.specificDays, [
      "2026-08-15",
      "2026-08-16",
      "2026-08-22",
      "2026-08-23",
    ]);
  });

  it("keeps Japanese and English copy only on the languages that have a page", () => {
    // Arrange / Act / Assert
    for (const occasion of OCCASIONS) {
      const ja = occasionCopy(occasion.id, "ja");
      const en = occasionCopy(occasion.id, "en");
      if (occasion.ja) {
        assert.ok(ja, occasion.id);
        assert.equal(ja.cta, "この内容で作る");
      } else {
        assert.equal(ja, null, occasion.id);
      }
      if (occasion.en) {
        assert.ok(en, occasion.id);
        assert.equal(en.cta, "Start with this template");
      } else {
        assert.equal(en, null, occasion.id);
      }
    }
  });

  it("uses the next Friday nights once December has passed, instead of waiting until next winter", () => {
    // Arrange
    const january = new Date("2026-01-10T12:00:00Z");

    // Act
    const template = resolveOccasionTemplate("bonenkai", "ja", january, "Asia/Tokyo");

    // Assert — 2026-01-10 is a Saturday, so the next four Fridays follow.
    assert.ok(template);
    assert.deepEqual(template.specificDays, [
      "2026-01-16",
      "2026-01-23",
      "2026-01-30",
      "2026-02-06",
    ]);
  });

  it("fills four January Friday and Saturday nights for 新年会, and leaves 신년회 on Fridays", () => {
    // Arrange
    const december = new Date("2026-12-16T03:00:00Z");
    const february = new Date("2027-02-10T03:00:00Z");

    // Act
    const japanese = resolveOccasionTemplate("shinnenkai", "ja", december, "Asia/Tokyo");
    const korean = resolveOccasionTemplate("shinnenkai", "ko", december, "Asia/Seoul");
    const later = resolveOccasionTemplate("shinnenkai", "ja", february, "Asia/Tokyo");

    // Assert — 2027-01-15 is a Friday. Korean stays on the older Friday window.
    assert.ok(japanese);
    assert.equal(japanese.formTitle, "新年会");
    assert.deepEqual(japanese.specificDays, [
      "2027-01-15",
      "2027-01-16",
      "2027-01-22",
      "2027-01-23",
    ]);
    assert.equal(japanese.timeStartMinutes, 19 * 60);
    assert.equal(japanese.timeEndMinutes, 22 * 60);
    assert.ok(korean);
    assert.equal(korean.formTitle, "신년회");
    assert.deepEqual(korean.specificDays, ["2027-01-08", "2027-01-15", "2027-01-22"]);
    assert.ok(later);
    assert.deepEqual(later.specificDays, [
      "2027-02-12",
      "2027-02-13",
      "2027-02-19",
      "2027-02-20",
    ]);
  });

  it("offers the weekend before Thanksgiving for Friendsgiving", () => {
    // Arrange / Act
    const template = resolveOccasionTemplate("friendsgiving", "en", noon, "America/New_York");

    // Assert — Thanksgiving 2026 is Thu Nov 26. The template is the three days before it.
    assert.ok(template);
    assert.deepEqual(template.specificDays, ["2026-11-20", "2026-11-21", "2026-11-22"]);
    assert.equal(template.timeStartMinutes, 15 * 60);
    assert.equal(template.timeEndMinutes, 21 * 60);
  });

  it("keeps 歓送迎会 on March and April Fridays when that season is still this spring", () => {
    // Arrange
    const today = zonedCalendarDay(noon, "Asia/Tokyo");

    // Act
    const days = datesForPlan(
      {
        kind: "season-dows",
        startMonth: 3,
        startDay: 13,
        endMonth: 4,
        endDay: 17,
        dows: [5],
        limit: 4,
        horizonDays: 220,
        fallback: { kind: "next-dows", dows: [5], count: 4 },
      },
      today,
    );

    // Assert
    assert.deepEqual(days, ["2027-03-19", "2027-03-26", "2027-04-02", "2027-04-09"]);
  });

  it("uses the English copy when that locale has no page", () => {
    // Act
    const friendsgiving = resolveOccasionTemplate(
      "friendsgiving",
      "ja",
      new Date("2026-11-26T12:00:00Z"),
      "America/New_York",
    );
    const bookClub = resolveOccasionTemplate(
      "book-club",
      "ko",
      new Date("2026-10-20T12:00:00Z"),
      "Asia/Seoul",
    );

    // Assert
    assert.ok(friendsgiving);
    const hanil = resolveOccasionTemplate("hanil", "ja", noon, "Asia/Tokyo");
    assert.ok(hanil);
    assert.equal(hanil.formTitle, "한일 모임");
    assert.deepEqual(hanil.specificDays, ["2026-10-23", "2026-10-30", "2026-11-06", "2026-11-13"]);
    assert.equal(friendsgiving.formTitle, "Friendsgiving");
    assert.deepEqual(friendsgiving.specificDays, ["2027-11-19", "2027-11-20", "2027-11-21"]);
    assert.ok(bookClub);
    assert.equal(bookClub.formTitle, "Book club");
    assert.equal(bookClub.specificDays[0], "2026-10-20");
    assert.equal(resolveOccasionTemplate("not-real", "ja", noon, "Asia/Tokyo"), null);
  });

  it("crosses New Year, stops at the horizon, and falls back when the window is empty", () => {
    // Act
    const across = datesForPlan(
      {
        kind: "season-dows",
        startMonth: 12,
        startDay: 20,
        endMonth: 1,
        endDay: 5,
        dows: [5],
        limit: 3,
        horizonDays: 400,
        fallback: { kind: "next-dows", dows: [1], count: 1 },
      },
      new Date(2026, 11, 1),
    );
    const inside = datesForPlan(
      {
        kind: "season-dows",
        startMonth: 12,
        startDay: 1,
        endMonth: 12,
        endDay: 31,
        dows: [5],
        limit: 2,
        horizonDays: 40,
        fallback: { kind: "next-dows", dows: [1], count: 1 },
      },
      new Date(2026, 11, 22),
    );
    const horizon = datesForPlan(
      {
        kind: "season-dows",
        startMonth: 3,
        startDay: 1,
        endMonth: 3,
        endDay: 31,
        dows: [5],
        limit: 2,
        horizonDays: 1,
        fallback: { kind: "next-dows", dows: [1], count: 1 },
      },
      new Date(2026, 9, 20),
    );
    const empty = datesForPlan(
      {
        kind: "season-dows",
        startMonth: 6,
        startDay: 1,
        endMonth: 6,
        endDay: 1,
        dows: [5],
        limit: 2,
        horizonDays: 40,
        fallback: { kind: "next-dows", dows: [2], count: 1 },
      },
      new Date(2026, 5, 1),
    );
    const past = datesForPlan(
      {
        kind: "season-dows",
        startMonth: 1,
        startDay: 1,
        endMonth: 1,
        endDay: 10,
        dows: [5],
        limit: 4,
        horizonDays: 400,
        fallback: { kind: "next-dows", dows: [5], count: 1 },
      },
      new Date(2026, 6, 1),
    );

    // Assert
    assert.deepEqual(across, ["2026-12-25", "2027-01-01"]);
    assert.deepEqual(inside, ["2026-12-25"]);
    assert.deepEqual(horizon, ["2026-10-26"]);
    assert.deepEqual(empty, ["2026-06-02"]);
    assert.deepEqual(past, ["2027-01-01", "2027-01-08"]);
  });
});

function formatDay(day: Date): string {
  const month = String(day.getMonth() + 1).padStart(2, "0");
  const date = String(day.getDate()).padStart(2, "0");
  return `${day.getFullYear()}-${month}-${date}`;
}
