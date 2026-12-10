import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  activeSlotWeek,
  buildSlotWeekPages,
  countOrganizerDays,
  mondayOfCalendarDay,
  shouldPageByWeek,
  shouldSummarizeUntouched,
  slotsInWeek,
  visibleWeekSlots,
  weekIdForViewerDate,
} from "@/lib/slot-weeks";

describe("long events page by Monday weeks", () => {
  it("counts organizer days and ignores a key that is not a date", () => {
    // Arrange
    const keys = ["2026-12-11T07:00", "2026-12-11T08:00", "nope", "2026-12-12T07:00"];

    // Act
    const days = countOrganizerDays(keys);
    const empty = countOrganizerDays([]);

    // Assert
    assert.equal(days, 2);
    assert.equal(empty, 0);
  });

  it("pages from the 15th organizer day and keeps 14 days on one table", () => {
    // Arrange / Act / Assert
    assert.equal(shouldPageByWeek(14), false);
    assert.equal(shouldPageByWeek(15), true);
    assert.equal(shouldPageByWeek(0), false);
  });

  it("summarizes a long untouched list and still lists a two-week event", () => {
    // Arrange / Act / Assert
    assert.equal(shouldSummarizeUntouched(14, 200), false);
    assert.equal(shouldSummarizeUntouched(15, 8), false);
    assert.equal(shouldSummarizeUntouched(100, 9), true);
  });

  it("maps Friday and Sunday onto the same Monday, and rejects a rolled day", () => {
    // Arrange / Act / Assert — 2026-12-11 is Friday, 2026-12-13 is Sunday, 2026-12-14 is Monday
    assert.equal(mondayOfCalendarDay("2026-12-11"), "2026-12-07");
    assert.equal(mondayOfCalendarDay("2026-12-13"), "2026-12-07");
    assert.equal(mondayOfCalendarDay("2026-12-14"), "2026-12-14");
    assert.equal(mondayOfCalendarDay("2026-02-31"), null);
    assert.equal(mondayOfCalendarDay("not-a-day"), null);
  });

  it("builds Friday–Sunday as the first page and drops a duplicate day", () => {
    // Arrange — unsorted, with a duplicate Friday and a junk token
    const days = ["2026-12-14", "2026-12-11", "2026-12-11", "2026-12-13", "bad", "2026-12-12"];

    // Act
    const pages = buildSlotWeekPages(days);
    const empty = buildSlotWeekPages([]);

    // Assert
    assert.deepEqual(empty, []);
    assert.deepEqual(
      pages.map((page) => page.days),
      [
        ["2026-12-11", "2026-12-12", "2026-12-13"],
        ["2026-12-14"],
      ],
    );
    assert.equal(pages[0]?.id, "2026-12-07");
    assert.equal(pages[0]?.start, "2026-12-11");
    assert.equal(pages[0]?.end, "2026-12-13");
    assert.equal(pages[1]?.start, "2026-12-14");
    assert.equal(pages[1]?.end, "2026-12-14");
  });

  it("stays on the first page when the id is missing, and follows a known id", () => {
    // Arrange
    const pages = buildSlotWeekPages(["2026-12-11", "2026-12-18"]);

    // Act / Assert
    assert.equal(activeSlotWeek([], null), null);
    assert.equal(activeSlotWeek(pages, null)?.id, "2026-12-07");
    assert.equal(activeSlotWeek(pages, "")?.id, "2026-12-07");
    assert.equal(activeSlotWeek(pages, "2026-12-14")?.id, "2026-12-14");
    assert.equal(activeSlotWeek(pages, "1999-01-01")?.id, "2026-12-07");
  });

  it("finds the week of a viewer day and misses a day that was not built", () => {
    // Arrange
    const pages = buildSlotWeekPages(["2026-12-11", "2026-12-18"]);

    // Act / Assert
    assert.equal(weekIdForViewerDate(pages, "2026-12-18"), "2026-12-14");
    assert.equal(weekIdForViewerDate(pages, "2026-12-11"), "2026-12-07");
    assert.equal(weekIdForViewerDate(pages, "2026-12-20"), null);
    assert.equal(weekIdForViewerDate([], "2026-12-11"), null);
  });

  it("keeps the same slot array when paging is off and filters when a week is active", () => {
    // Arrange
    const slots = [
      { viewerDate: "2026-12-11", slotKey: "a" },
      { viewerDate: "2026-12-18", slotKey: "b" },
    ];
    const pages = buildSlotWeekPages(slots.map((slot) => slot.viewerDate));
    const first = pages[0] ?? null;

    // Act
    const all = slotsInWeek(slots, null);
    const week = slotsInWeek(slots, first);
    const hidden = visibleWeekSlots(slots, [], null);
    const onePage = visibleWeekSlots(slots, pages.slice(0, 1), null);
    const opened = visibleWeekSlots(slots, pages, null);
    const jumped = visibleWeekSlots(slots, pages, "2026-12-14");
    const unknown = visibleWeekSlots(slots, pages, "1999-01-01");

    // Assert — a short grid must be the same array the parent already held
    assert.equal(all, slots);
    assert.deepEqual(
      week.map((slot) => slot.slotKey),
      ["a"],
    );
    assert.equal(hidden.slots, slots);
    assert.equal(hidden.active, null);
    assert.equal(onePage.active, null);
    assert.equal(onePage.slots, slots);
    assert.equal(opened.active?.id, "2026-12-07");
    assert.deepEqual(
      opened.slots.map((slot) => slot.slotKey),
      ["a"],
    );
    assert.equal(jumped.active?.id, "2026-12-14");
    assert.deepEqual(
      jumped.slots.map((slot) => slot.slotKey),
      ["b"],
    );
    assert.equal(unknown.active?.id, "2026-12-07");
  });
});
