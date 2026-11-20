import assert from "node:assert/strict";
import { describe, it } from "node:test";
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
});

function formatDay(day: Date): string {
  const month = String(day.getMonth() + 1).padStart(2, "0");
  const date = String(day.getDate()).padStart(2, "0");
  return `${day.getFullYear()}-${month}-${date}`;
}
