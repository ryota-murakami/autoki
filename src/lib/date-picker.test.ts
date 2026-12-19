import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  MIN_DAY_TARGET_PX,
  WEEKDAY_LABELS,
  accessibleDayLabel,
  applyRangeTap,
  buildMonthGrid,
  canShowPreviousMonth,
  dayCellWidth,
  daysInMonth,
  monthKey,
  monthTitle,
  moveCalendarFocus,
  orderedRange,
  popoverBox,
  shiftMonth,
  shiftMonthClamped,
  weekStartSunday,
  weekdayIndex,
} from "./date-picker";

describe("month calendar", () => {
  it("opens October 2026 on Sunday September 27, marks the 28th as today, and disables earlier days", () => {
    // Arrange
    const today = "2026-10-28";

    // Act
    const weeks = buildMonthGrid("2026-10", today, today);

    // Assert — Oct 1 2026 is Thursday, so the first cell is the previous Sunday
    assert.equal(weeks.length, 5);
    assert.equal(weeks[0]?.[0]?.iso, "2026-09-27");
    assert.equal(weeks[0]?.[0]?.inMonth, false);
    assert.equal(weeks[0]?.[0]?.disabled, true);
    assert.equal(weeks[0]?.[4]?.iso, "2026-10-01");
    assert.equal(weeks[0]?.[4]?.inMonth, true);
    const todayCell = weeks.flat().find((cell) => cell.iso === "2026-10-28");
    const yesterday = weeks.flat().find((cell) => cell.iso === "2026-10-27");
    assert.equal(todayCell?.isToday, true);
    assert.equal(todayCell?.disabled, false);
    assert.equal(yesterday?.isToday, false);
    assert.equal(yesterday?.disabled, true);
    assert.equal(weeks.at(-1)?.at(-1)?.iso, "2026-10-31");
    for (const week of weeks) {
      assert.equal(weekdayIndex(week[0]?.iso ?? ""), 0);
    }
  });

  it("labels the week 日 through 土 in Japanese and Sun through Sat in English, starting on Sunday", () => {
    // Arrange / Act / Assert
    assert.deepEqual(WEEKDAY_LABELS.ja, ["日", "月", "火", "水", "木", "金", "土"]);
    assert.deepEqual(WEEKDAY_LABELS.en, ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
    assert.deepEqual(WEEKDAY_LABELS.ko, ["일", "월", "화", "수", "목", "금", "토"]);
    assert.equal(weekdayIndex("2026-10-25"), 0);
    assert.equal(weekdayIndex("2026-10-28"), 3);
    assert.equal(monthTitle("2026-10", "ja"), "2026年10月");
    assert.equal(monthTitle("2026-10", "en"), "October 2026");
    assert.equal(
      accessibleDayLabel("2026-10-28", "ja", "2026-10-28", "今日"),
      "2026年10月28日 水曜日, 今日",
    );
    assert.equal(
      accessibleDayLabel("2026-10-28", "en", "2026-10-29", "Today"),
      "Wednesday, October 28, 2026",
    );
  });

  it("hides the previous month when that month is entirely before today", () => {
    // Arrange / Act / Assert
    assert.equal(canShowPreviousMonth("2026-10", "2026-10-28"), false);
    assert.equal(canShowPreviousMonth("2026-11", "2026-10-28"), true);
    assert.equal(shiftMonth("2026-12", 1), "2027-01");
    assert.equal(shiftMonth("2026-01", -1), "2025-12");
  });
});

describe("date range taps", () => {
  it("sets the start on the first tap and the end on the second, swapping when the end is earlier", () => {
    // Arrange
    const initial = { start: "2026-10-28", end: "2026-11-03", pending: false };

    // Act
    const startOnly = applyRangeTap(initial, "2026-11-02");
    const forward = applyRangeTap(startOnly, "2026-11-10");
    const backward = applyRangeTap(startOnly, "2026-10-29");
    const restarted = applyRangeTap(forward, "2026-12-01");

    // Assert
    assert.deepEqual(startOnly, { start: "2026-11-02", end: "2026-11-02", pending: true });
    assert.deepEqual(forward, { start: "2026-11-02", end: "2026-11-10", pending: false });
    assert.deepEqual(backward, { start: "2026-10-29", end: "2026-11-02", pending: false });
    assert.deepEqual(restarted, { start: "2026-12-01", end: "2026-12-01", pending: true });
    assert.deepEqual(orderedRange("2026-11-10", "2026-11-02"), {
      start: "2026-11-02",
      end: "2026-11-10",
    });
  });
});

describe("calendar keyboard", () => {
  it("moves by a day or a week and stops on today instead of entering a past day", () => {
    // Arrange
    const today = "2026-10-28";

    // Act / Assert
    assert.equal(moveCalendarFocus(today, "ArrowLeft", today), today);
    assert.equal(moveCalendarFocus(today, "ArrowRight", today), "2026-10-29");
    assert.equal(moveCalendarFocus("2026-10-29", "ArrowUp", today), today);
    assert.equal(moveCalendarFocus(today, "ArrowDown", today), "2026-11-04");
    assert.equal(moveCalendarFocus("2026-10-30", "Home", today), today);
    assert.equal(moveCalendarFocus(today, "End", today), "2026-10-31");
    assert.equal(moveCalendarFocus("2026-11-28", "PageUp", today), today);
    assert.equal(moveCalendarFocus("2026-10-31", "PageDown", today), "2026-11-30");
    assert.equal(moveCalendarFocus(today, "Tab", today), null);
  });
});

describe("calendar placement", () => {
  it("keeps the popover inside a phone width and a desktop width", () => {
    // Arrange
    const phone = popoverBox({
      anchorTop: 400,
      anchorBottom: 444,
      anchorLeft: 16,
      viewportWidth: 320,
      viewportHeight: 640,
      panelHeight: 460,
    });
    const desktop = popoverBox({
      anchorTop: 700,
      anchorBottom: 744,
      anchorLeft: 1000,
      viewportWidth: 1280,
      viewportHeight: 800,
      panelHeight: 460,
    });

    // Act / Assert — the box never crosses the viewport
    assert.equal(phone.placement, "sheet");
    assert.equal(phone.left, 0);
    assert.equal(phone.width, 320);
    assert.ok(phone.left + phone.width <= 320);
    assert.equal(desktop.placement, "top");
    assert.ok(desktop.left >= 8);
    assert.ok(desktop.left + desktop.width <= 1280 - 8);
    assert.ok(desktop.top >= 8);
    assert.ok(desktop.top + Math.min(460, desktop.maxHeight) <= 800 - 8);
    assert.ok(desktop.maxHeight >= 460);
    // 300px below the field clips the month; the taller side above is used instead.
    const lowerField = popoverBox({
      anchorTop: 480,
      anchorBottom: 524,
      anchorLeft: 80,
      viewportWidth: 1280,
      viewportHeight: 832,
      panelHeight: 480,
    });
    assert.equal(lowerField.placement, "top");
    assert.ok(lowerField.left + lowerField.width <= 1280 - 8);
  });

  it("keeps each day at least 44px wide from a 320px phone through desktop", () => {
    // Arrange
    const widths = [320, 375, 390, 768, 1280];

    // Act / Assert
    for (const width of widths) {
      assert.ok(
        dayCellWidth(width) >= MIN_DAY_TARGET_PX,
        `day column at ${width}px was ${dayCellWidth(width)}`,
      );
    }
    assert.equal(dayCellWidth(320), (320 - 8) / 7);
  });
});

describe("invalid dates and Korean labels", () => {
  it("rejects a value that is not a date and names October in Korean", () => {
    // Act / Assert
    assert.equal(weekdayIndex("nope"), -1);
    assert.equal(monthKey("nope"), "");
    assert.equal(shiftMonth("nope", 1), "nope");
    assert.equal(daysInMonth("nope"), 0);
    assert.equal(monthTitle("nope", "en"), "nope");
    assert.equal(monthTitle("2026-10", "ko"), "2026년 10월");
    assert.equal(monthTitle("2026-13", "en"), "13 2026");
    assert.equal(accessibleDayLabel("nope", "en", "2026-10-28", "today"), "nope");
    assert.equal(
      accessibleDayLabel("2026-10-28", "ko", "2026-10-28", "오늘"),
      "2026년 10월 28일 수요일, 오늘",
    );
    assert.equal(
      accessibleDayLabel("2026-13-01", "en", "2026-10-28", "today"),
      "Friday, 13 1, 2026",
    );
    assert.equal(weekStartSunday("nope"), "nope");
    assert.equal(canShowPreviousMonth("nope", "2026-10-28"), false);
    assert.deepEqual(buildMonthGrid("nope", "2026-10-28", "2026-10-28"), []);
    assert.equal(shiftMonthClamped("nope", 1), "nope");
    assert.equal(shiftMonthClamped("2026-01-31", 1), "2026-02-28");
    assert.deepEqual(orderedRange("2026-11-02", "2026-11-10"), {
      start: "2026-11-02",
      end: "2026-11-10",
    });
    assert.deepEqual(orderedRange("2026-11-02", "2026-11-02"), {
      start: "2026-11-02",
      end: "2026-11-02",
    });
  });

  it("places the popover below the field, in a tight viewport, and as a zero-height sheet", () => {
    // Act
    const below = popoverBox({
      anchorTop: 40,
      anchorBottom: 80,
      anchorLeft: 0,
      viewportWidth: 1280,
      viewportHeight: 900,
      panelHeight: 460,
    });
    const tight = popoverBox({
      anchorTop: 88,
      anchorBottom: 292,
      anchorLeft: 0,
      viewportWidth: 1280,
      viewportHeight: 400,
      panelHeight: 100,
    });
    const sheet = popoverBox({
      anchorTop: 0,
      anchorBottom: 1,
      anchorLeft: 0,
      viewportWidth: 320,
      viewportHeight: 4,
      panelHeight: 460,
    });

    // Assert
    assert.deepEqual(below, { placement: "bottom", left: 8, top: 88, width: 352, maxHeight: 884 });
    assert.deepEqual(tight, { placement: "bottom", left: 8, top: 292, width: 352, maxHeight: 384 });
    assert.deepEqual(sheet, { placement: "sheet", left: 0, top: 0, width: 320, maxHeight: 0 });
  });
});
