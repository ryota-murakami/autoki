import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bestTimeLabel,
  buildSlotKey,
  buildViewerSlotGrid,
  computeOverlap,
  formatClockMinutes,
  formatScore,
  formatSlotInTimezone,
  generateSlotKeys,
  getBestSlots,
  getDisplaySlots,
  isLegacyHourlyEvent,
  parseSlotKey,
  parseSpecificDatetimes,
  type AvailabilityInput,
  type EventSlotConfig,
} from "./slots";

const hourlyLegacy: EventSlotConfig = {
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range",
  rangeStart: "2026-10-19",
  rangeEnd: "2026-10-19",
  timeStart: 9,
  timeEnd: 12,
};

describe("parseSlotKey", () => {
  it("parses legacy hourly keys as :00 so old answers still match the grid", () => {
    // Arrange / Act
    const parsed = parseSlotKey("2026-10-19T09");

    // Assert
    assert.deepEqual(parsed, { date: "2026-10-19", hour: 9, minute: 0 });
  });

  it("parses half-hour keys used by 30-minute slots", () => {
    // Arrange / Act
    const parsed = parseSlotKey("2026-10-19T09:30");

    // Assert
    assert.deepEqual(parsed, { date: "2026-10-19", hour: 9, minute: 30 });
  });
});

describe("generateSlotKeys", () => {
  it("keeps YYYY-MM-DDTHH keys on pre-migration events so stored yes lists still count", () => {
    // Arrange
    assert.equal(isLegacyHourlyEvent(hourlyLegacy), true);

    // Act
    const keys = generateSlotKeys(hourlyLegacy);

    // Assert
    assert.deepEqual(keys, [
      "2026-10-19T09",
      "2026-10-19T10",
      "2026-10-19T11",
    ]);
    assert.equal(buildSlotKey("2026-10-19", 9), "2026-10-19T09");
  });

  it("emits 30-minute :00 and :30 starts inside the window", () => {
    // Arrange
    const config: EventSlotConfig = {
      ...hourlyLegacy,
      slotDurationMinutes: 30,
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 11 * 60,
    };

    // Act
    const keys = generateSlotKeys(config);

    // Assert
    assert.deepEqual(keys, [
      "2026-10-19T09:00",
      "2026-10-19T09:30",
      "2026-10-19T10:00",
      "2026-10-19T10:30",
    ]);
  });

  it("steps 90-minute slots from a :30 start and drops a slot that would overrun the window", () => {
    // Arrange
    const config: EventSlotConfig = {
      ...hourlyLegacy,
      slotDurationMinutes: 90,
      timeStartMinutes: 9 * 60 + 30,
      timeEndMinutes: 18 * 60,
    };

    // Act
    const keys = generateSlotKeys(config);

    // Assert
    assert.deepEqual(keys, [
      "2026-10-19T09:30",
      "2026-10-19T11:00",
      "2026-10-19T12:30",
      "2026-10-19T14:00",
      "2026-10-19T15:30",
    ]);
  });

  it("uses only the listed individual datetimes in datetimes mode", () => {
    // Arrange
    const config: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "datetimes",
      timeStart: 0,
      timeEnd: 24,
      specificDatetimes: JSON.stringify([
        "2026-10-20T10:30",
        "2026-10-19T14:00",
        "2026-10-19T14:15",
      ]),
    };

    // Act
    const keys = generateSlotKeys(config);

    // Assert
    assert.deepEqual(keys, ["2026-10-19T14:00", "2026-10-20T10:30"]);
  });
});

describe("parseSpecificDatetimes", () => {
  it("rejects times that are not :00 or :30", () => {
    // Arrange / Act
    const keys = parseSpecificDatetimes(["2026-10-19T14:15", "2026-10-19T14:00"]);

    // Assert
    assert.deepEqual(keys, ["2026-10-19T14:00"]);
  });
});

describe("computeOverlap", () => {
  it("ranks yes=1 and maybe=0.5 and exposes per-state counts", () => {
    // Arrange
    const keys = ["2026-10-19T09", "2026-10-19T10"];
    const responses: AvailabilityInput[] = [
      { displayName: "田中", slots: ["2026-10-19T09", "2026-10-19T10"] },
      { displayName: "Alex", answers: { "2026-10-19T09": "maybe" } },
      {
        displayName: "Sam",
        answers: {
          "2026-10-19T09": "yes",
          "2026-10-19T10": "maybe",
        },
      },
    ];

    // Act
    const overlaps = computeOverlap(keys, responses, "Asia/Tokyo");
    const nine = overlaps[0];
    const ten = overlaps[1];
    const best = getBestSlots(overlaps, 2);

    // Assert
    assert.equal(nine.yesCount, 2);
    assert.equal(nine.maybeCount, 1);
    assert.equal(nine.noCount, 0);
    assert.equal(nine.score, 2.5);
    assert.equal(nine.everyoneCanAttend, true);
    assert.equal(nine.everyoneYes, false);
    assert.equal(ten.score, 1.5);
    assert.equal(ten.everyoneCanAttend, false);
    assert.deepEqual(
      best.map((slot) => slot.slotKey),
      ["2026-10-19T09", "2026-10-19T10"],
    );
    assert.equal(formatScore(2.5), "2.5");
  });

  it("highlights a slot only when every respondent is yes or maybe", () => {
    // Arrange
    const overlaps = computeOverlap(
      ["2026-10-19T09"],
      [
        { displayName: "A", answers: { "2026-10-19T09": "yes" } },
        { displayName: "B", answers: {} },
      ],
      "UTC",
    );

    // Act / Assert
    assert.equal(overlaps[0].everyoneCanAttend, false);
    assert.equal(overlaps[0].noCount, 1);
  });
});

describe("formatSlotInTimezone", () => {
  it("shows a New York evening in Tokyo when Best times follows the display zone", () => {
    // Arrange
    const slotKey = "2026-10-28T17:00";

    // Act
    const inTokyo = formatSlotInTimezone(slotKey, "America/New_York", "Asia/Tokyo");
    const inNewYork = formatSlotInTimezone(
      slotKey,
      "America/New_York",
      "America/New_York",
    );

    // Assert — 17:00 EDT is 06:00 JST the next morning, not the organizer clock.
    assert.equal(inTokyo, "2026-10-29 06:00 (Asia/Tokyo)");
    assert.equal(inNewYork, "2026-10-28 17:00 (America/New_York)");
  });

  it("uses the heatmap's display slot so Best times cannot stay on the organizer zone", () => {
    // Arrange
    const slotKey = "2026-10-28T17:00";
    const displaySlots = getDisplaySlots([slotKey], "America/New_York", "Asia/Tokyo");

    // Act
    const label = bestTimeLabel(displaySlots, slotKey, "America/New_York", "Asia/Tokyo");

    // Assert — 17:00 in New York is 06:00 the next morning in Tokyo.
    assert.equal(label, "2026-10-29 06:00 (Asia/Tokyo)");
  });

  it("keeps a legacy hourly key on the same instant after the display zone changes", () => {
    // Arrange / Act
    const label = formatSlotInTimezone("2026-10-19T09", "America/New_York", "Asia/Tokyo");

    // Assert
    assert.equal(label, "2026-10-19 22:00 (Asia/Tokyo)");
  });
});

describe("buildViewerSlotGrid", () => {
  it("builds day columns and time rows including a slot that crosses midnight westward", () => {
    // Arrange
    const slots = getDisplaySlots(
      ["2026-10-19T00:00"],
      "Asia/Tokyo",
      "America/Los_Angeles",
    );

    // Act
    const grid = buildViewerSlotGrid(slots);

    // Assert
    assert.deepEqual(grid.days, ["2026-10-18"]);
    assert.deepEqual(grid.times, ["08:00"]);
    assert.equal(grid.at("2026-10-18", "08:00")?.slotKey, "2026-10-19T00:00");
  });
});

describe("formatClockMinutes", () => {
  it("formats 24:00 for the exclusive end of a full-day window", () => {
    // Arrange / Act / Assert
    assert.equal(formatClockMinutes(9 * 60 + 30), "09:30");
    assert.equal(formatClockMinutes(1440), "24:00");
  });
});
