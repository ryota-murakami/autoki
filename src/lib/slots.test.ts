import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  addCalendarDays,
  addedAtForSlots,
  attendanceTotals,
  bestTimeLabel,
  bestWindowsAreTied,
  buildSlotKey,
  buildViewerSlotGrid,
  calendarDateInTimeZone,
  compareSlotKeys,
  computeOverlap,
  detectTimezone,
  formatClockMinutes,
  formatClockRange,
  formatScore,
  formatSlotInTimezone,
  createSlotFailure,
  defaultCreateDate,
  defaultTimeEndMinutes,
  durationThatFitsWindow,
  emptyCandidateReason,
  generateSlotKeys,
  getBestSlots,
  confirmedWindowSpan,
  mergeConsecutiveBestSlots,
  groupSlotsByViewerDate,
  heatmapClass,
  heatmapFillClass,
  heatmapOutline,
  hoursFromMinuteWindow,
  getDefaultDateRange,
  getDisplaySlots,
  hydrateStoredAnswers,
  isCalendarDay,
  isLegacyHourlyEvent,
  listCalendarDays,
  listHalfHourMinutes,
  overlapAttendanceLabel,
  untouchedSlotKeys,
  parseAddedSlots,
  parseRemovedSlots,
  recommendationSurface,
  resolveSlotDuration,
  editSpecificDayChoices,
  specificDayChoices,
  timezoneOptionLabel,
  timezoneSelectOptions,
  parseSlotKey,
  parseSpecificDatetimes,
  type AvailabilityInput,
  type EventSlotConfig,
  type SlotOverlap,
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

  it("turns a 20:00–20:30 window with a 60-minute choice into one 30-minute slot", () => {
    // Arrange — the length does not fit, so the window itself is the slot
    const config: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-10-28",
      rangeEnd: "2026-10-28",
      timeStart: 20,
      timeEnd: 21,
      slotDurationMinutes: 60,
      timeStartMinutes: 20 * 60,
      timeEndMinutes: 20 * 60 + 30,
    };

    // Act
    const keys = generateSlotKeys(config);
    const specific = generateSlotKeys({
      ...config,
      dateMode: "specific",
      rangeStart: null,
      rangeEnd: null,
      specificDays: JSON.stringify(["2026-10-28"]),
    });

    // Assert — one start, and the stored length matches 20:30
    assert.equal(durationThatFitsWindow(20 * 60, 20 * 60 + 30, 60), 30);
    assert.equal(resolveSlotDuration(config), 30);
    assert.deepEqual(keys, ["2026-10-28T20:00"]);
    assert.deepEqual(specific, ["2026-10-28T20:00"]);
  });

  it("drops a trailing partial when the window already holds a full slot", () => {
    // Arrange — 90 minutes is longer than 60, so 21:00–21:30 is not its own slot
    const config: EventSlotConfig = {
      ...hourlyLegacy,
      rangeStart: "2026-10-28",
      rangeEnd: "2026-10-28",
      slotDurationMinutes: 60,
      timeStartMinutes: 20 * 60,
      timeEndMinutes: 21 * 60 + 30,
    };

    // Act
    const keys = generateSlotKeys(config);

    // Assert
    assert.equal(resolveSlotDuration(config), 60);
    assert.deepEqual(keys, ["2026-10-28T20:00"]);
  });

  it("keeps a morning slot that already ended when a later slot that day is still open", () => {
    // Arrange — 11:30 in Tokyo on 2026-10-28. 11:00–12:00 has not ended.
    const config: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-10-28",
      rangeEnd: "2026-10-28",
      timeStart: 9,
      timeEnd: 12,
      slotDurationMinutes: 60,
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 12 * 60,
    };
    const now = new Date("2026-10-28T02:30:00.000Z");

    // Act
    const keys = generateSlotKeys(config);

    // Assert — past hours stay. Creation is allowed because 11:00 is still open.
    assert.deepEqual(keys, [
      "2026-10-28T09:00",
      "2026-10-28T10:00",
      "2026-10-28T11:00",
    ]);
    assert.equal(createSlotFailure(config, now), null);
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

describe("create slot failure", () => {
  const shortEvening: EventSlotConfig = {
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart: "2026-10-28",
    rangeEnd: "2026-10-28",
    timeStart: 20,
    timeEnd: 21,
    slotDurationMinutes: 60,
    timeStartMinutes: 20 * 60,
    timeEndMinutes: 20 * 60 + 30,
  };

  it("allows 20:00–20:30 on a 60-minute choice while that slot is still ahead", () => {
    // Arrange — 18:28 in Tokyo, before the clamped 20:00–20:30 slot ends
    const now = new Date("2026-10-28T09:28:00.000Z");

    // Act
    const failure = createSlotFailure(shortEvening, now);

    // Assert
    assert.equal(failure, null);
  });

  it("says today's times have passed only when every slot has already ended", () => {
    // Arrange — 21:00 in Tokyo, after the only slot's 20:30 end
    const now = new Date("2026-10-28T12:00:00.000Z");
    const withTomorrow: EventSlotConfig = {
      ...shortEvening,
      rangeEnd: "2026-10-29",
    };

    // Act
    const todayOnly = createSlotFailure(shortEvening, now);
    const tomorrowStillOpen = createSlotFailure(withTomorrow, now);
    const tomorrowKeys = generateSlotKeys(withTomorrow);

    // Assert — tomorrow keeps today's past slot in the grid
    assert.equal(todayOnly, "times_passed");
    assert.equal(tomorrowStillOpen, null);
    assert.deepEqual(tomorrowKeys, ["2026-10-28T20:00", "2026-10-29T20:00"]);
  });

  it("names a short window when generation still produced nothing", () => {
    // Arrange — message selection for the empty-key path. Clamping normally emits a slot first.
    const noDays: EventSlotConfig = {
      ...shortEvening,
      rangeStart: null,
      rangeEnd: null,
    };

    // Act
    const shortWindow = emptyCandidateReason(shortEvening);
    const missingDays = emptyCandidateReason(noDays);
    const reversed = createSlotFailure(
      { ...shortEvening, rangeStart: "2026-10-29", rangeEnd: "2026-10-28" },
      new Date("2026-10-28T09:28:00.000Z"),
    );

    // Assert
    assert.equal(shortWindow, "window_too_short");
    assert.equal(missingDays, "dates_required");
    assert.equal(reversed, "dates_required");
  });
});

describe("default time end", () => {
  it("places the end one slot after the start and stops at 24:00", () => {
    // Arrange / Act / Assert
    assert.equal(defaultTimeEndMinutes(9 * 60, 60), 10 * 60);
    assert.equal(defaultTimeEndMinutes(20 * 60, 60), 21 * 60);
    assert.equal(defaultTimeEndMinutes(20 * 60, 30), 20 * 60 + 30);
    assert.equal(defaultTimeEndMinutes(23 * 60 + 30, 60), 24 * 60);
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

  it("counts a legacy hourly yes on the same minute slot", () => {
    // Arrange / Act
    const overlaps = computeOverlap(
      ["2026-10-19T09:00"],
      [{ displayName: "田中", slots: ["2026-10-19T09"] }],
      "Asia/Tokyo",
    );

    // Assert
    assert.equal(overlaps[0]?.yesCount, 1);
    assert.equal(overlaps[0]?.noCount, 0);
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

  it("counts an explicit unanswered mark as neither yes nor no", () => {
    // Arrange
    const overlaps = computeOverlap(
      ["2026-10-19T09:00", "2026-10-19T10:00"],
      [
        {
          displayName: "田中",
          answers: {
            "2026-10-19T09:00": "yes",
            "2026-10-19T10:00": "unanswered",
          },
        },
        {
          displayName: "Alex",
          answers: {
            "2026-10-19T09:00": "yes",
            "2026-10-19T10:00": "no",
          },
        },
      ],
      "Asia/Tokyo",
    );

    // Act
    const nine = overlaps[0];
    const ten = overlaps[1];

    // Assert — 全員参加可 still needs every person on yes for that slot
    assert.equal(nine?.yesCount, 2);
    assert.equal(nine?.noCount, 0);
    assert.equal(nine?.unansweredCount, 0);
    assert.equal(nine?.everyoneYes, true);
    assert.equal(ten?.score, 0);
    assert.equal(ten?.noCount, 1);
    assert.equal(ten?.unansweredCount, 1);
    assert.equal(ten?.everyoneCanAttend, false);
    assert.equal(ten?.everyoneYes, false);
    assert.deepEqual(ten?.unansweredNames, ["田中"]);
    assert.deepEqual(ten?.noNames, ["Alex"]);
  });

  it("calls a slot 全員参加可 only when every respondent said yes", () => {
    // Arrange
    const maybeOnly = computeOverlap(
      ["2026-10-27T10:00"],
      [{ displayName: "A", answers: { "2026-10-27T10:00": "maybe" } }],
      "America/Indianapolis",
    );
    const allYes = computeOverlap(
      ["2026-10-27T10:00"],
      [{ displayName: "A", answers: { "2026-10-27T10:00": "yes" } }],
      "America/Indianapolis",
    );
    const labels = {
      allYes: "全員参加可",
      includingMaybe: "全員が行けるか、たぶん",
    };

    // Act / Assert — one たぶん is not "everyone can attend"
    assert.equal(maybeOnly[0]?.yesCount, 0);
    assert.equal(maybeOnly[0]?.maybeCount, 1);
    assert.equal(maybeOnly[0]?.everyoneCanAttend, true);
    assert.equal(maybeOnly[0]?.everyoneYes, false);
    assert.equal(overlapAttendanceLabel(maybeOnly[0]!, labels), "全員が行けるか、たぶん");
    assert.equal(overlapAttendanceLabel(allYes[0]!, labels), "全員参加可");

    // Maybe off: the same たぶん does not score and does not paint amber.
    const yesOnly = computeOverlap(
      ["2026-10-27T10:00", "2026-10-27T11:00"],
      [
        { displayName: "A", answers: { "2026-10-27T10:00": "maybe", "2026-10-27T11:00": "yes" } },
        { displayName: "B", answers: { "2026-10-27T10:00": "yes", "2026-10-27T11:00": "yes" } },
      ],
      "America/Indianapolis",
      undefined,
      { countMaybe: false },
    );
    assert.equal(yesOnly[0]?.score, 1);
    assert.equal(yesOnly[0]?.yesCount, 1);
    assert.deepEqual(yesOnly[0]?.maybeNames, ["A"]);
    assert.equal(yesOnly[0]?.everyoneCanAttend, false);
    assert.equal(yesOnly[0]?.everyoneYes, false);
    assert.equal(yesOnly[1]?.score, 2);
    assert.equal(yesOnly[1]?.everyoneYes, true);
    assert.equal(overlapAttendanceLabel(yesOnly[0]!, labels), null);
    assert.equal(recommendationSurface(yesOnly[0]!).includes("amber"), false);
    assert.equal(recommendationSurface(yesOnly[1]!).includes("emerald"), true);
    assert.equal(
      heatmapFillClass(yesOnly[0]!.score, 2, yesOnly[0]!).includes("amber"),
      false,
    );
    assert.deepEqual(
      getBestSlots(yesOnly, 2).map((slot) => slot.slotKey),
      ["2026-10-27T11:00", "2026-10-27T10:00"],
    );
    assert.equal(
      overlapAttendanceLabel(
        { everyoneYes: false, everyoneCanAttend: false },
        { allYes: "Everyone can attend", includingMaybe: "Everyone is yes or maybe" },
      ),
      null,
    );
  });
});

describe("hydrateStoredAnswers", () => {
  it("shows a saved legacy blank as no and a later addition as unanswered", () => {
    // Arrange
    const stored = { "2026-10-28T18:00": "yes" as const };

    // Act
    const hydrated = hydrateStoredAnswers(
      stored,
      ["2026-10-28T18:00", "2026-10-28T19:00", "2026-11-02T19:00"],
      "2026-10-21T00:00:00.000Z",
      { "2026-11-02T19:00": "2026-10-26T01:00:00.000Z" },
    );

    // Assert — old 不可 stays 不可; the hour added afterwards stays grey
    assert.deepEqual(hydrated, {
      "2026-10-28T18:00": "yes",
      "2026-10-28T19:00": "no",
      "2026-11-02T19:00": "unanswered",
    });
  });

  it("shows a legacy hourly yes on the same minute slot", () => {
    // Arrange / Act
    const hydrated = hydrateStoredAnswers(
      { "2026-10-28T18": "yes" },
      ["2026-10-28T18:00", "2026-10-28T18:30"],
      "2026-10-01T00:00:00.000Z",
    );
    const back = hydrateStoredAnswers(
      { "2026-10-28T18:00": "maybe" },
      ["2026-10-28T18"],
      "2026-10-01T00:00:00.000Z",
    );

    // Assert — the hour is the same clock; :30 was never answered
    assert.equal(hydrated["2026-10-28T18:00"], "yes");
    assert.equal(hydrated["2026-10-28T18:30"], "no");
    assert.equal(back["2026-10-28T18"], "maybe");
  });

  it("keeps explicit unanswered and no when that person edits", () => {
    // Arrange
    const stored = {
      "2026-10-28T18:00": "yes" as const,
      "2026-10-28T19:00": "unanswered" as const,
      "2026-10-28T20:00": "no" as const,
    };

    // Act
    const hydrated = hydrateStoredAnswers(
      stored,
      ["2026-10-28T18:00", "2026-10-28T19:00", "2026-10-28T20:00"],
      "2026-10-27T00:00:00.000Z",
    );

    // Assert
    assert.equal(hydrated["2026-10-28T19:00"], "unanswered");
    assert.equal(hydrated["2026-10-28T20:00"], "no");
  });
});

describe("default create date", () => {
  it("keeps today before 09:00 and moves to tomorrow once that start has begun", () => {
    // Arrange — 08:30, 09:00, and 12:00 in Tokyo on 2026-11-15
    const early = new Date("2026-11-14T23:30:00.000Z");
    const atStart = new Date("2026-11-15T00:00:00.000Z");
    const afternoon = new Date("2026-11-15T03:00:00.000Z");

    // Act
    const stillToday = defaultCreateDate("Asia/Tokyo", early, 9 * 60);
    const fromNine = defaultCreateDate("Asia/Tokyo", atStart, 9 * 60);
    const later = defaultCreateDate("Asia/Tokyo", afternoon, 9 * 60);
    const open = createSlotFailure(
      {
        organizerTimezone: "Asia/Tokyo",
        dateMode: "fixed",
        specificDatetimes: JSON.stringify([`${later}T09:00/11:00`]),
        timeStart: 0,
        timeEnd: 24,
        timeStartMinutes: 9 * 60,
        timeEndMinutes: 11 * 60,
        slotDurationMinutes: 120,
      },
      afternoon,
    );

    // Assert — the default 09:00–11:00 block is still ahead, in Tokyo and New York
    assert.equal(stillToday, "2026-11-15");
    assert.equal(fromNine, "2026-11-16");
    assert.equal(later, "2026-11-16");
    assert.equal(open, null);
    assert.equal(
      defaultCreateDate("America/New_York", new Date("2026-11-15T13:59:00.000Z"), 9 * 60),
      "2026-11-15",
    );
    assert.equal(
      defaultCreateDate("America/New_York", new Date("2026-11-15T14:00:00.000Z"), 9 * 60),
      "2026-11-16",
    );
  });
});

describe("timezone select options", () => {
  it("keeps the viewer zone selectable when it is not a preset", () => {
    // Arrange / Act
    const options = timezoneSelectOptions(["America/Indianapolis", "Asia/Tokyo"]);

    // Assert — Asia/Tokyo is already a preset, Indianapolis has to be inserted
    assert.equal(
      options.some((option) => option.value === "America/Indianapolis"),
      true,
    );
    assert.equal(options.filter((option) => option.value === "Asia/Tokyo").length, 1);
    assert.equal(
      options.find((option) => option.value === "Asia/Tokyo")?.label,
      "Tokyo (JST)",
    );
    assert.equal(timezoneOptionLabel("Asia/Tokyo", "ja"), "東京 (JST)");
    assert.equal(timezoneOptionLabel("Asia/Tokyo", "ko"), "도쿄 (JST)");
    assert.equal(formatClockRange("10:00", 120), "10:00–12:00");
  });
});

describe("specific day choices", () => {
  it("starts on today in America/Indianapolis instead of the previous calendar day", () => {
    // Arrange — noon in Indianapolis on 2026-10-25
    const noon = new Date("2026-10-25T16:00:00.000Z");

    // Act
    const days = specificDayChoices("America/Indianapolis", "2026-10-24", 14, noon);
    const range = getDefaultDateRange("America/Indianapolis", noon);

    // Assert
    assert.equal(days[0], "2026-10-25");
    assert.equal(days[1], "2026-10-26");
    assert.equal(days.length, 14);
    assert.equal(days.at(-1), "2026-11-07");
    assert.equal(range.start, "2026-10-25");
    assert.equal(range.end, "2026-10-31");
  });

  it("keeps the evening before UTC midnight on the visitor's calendar day", () => {
    // Arrange — 2026-10-25 02:30 UTC is still 2026-10-24 in Indianapolis
    const evening = new Date("2026-10-25T02:30:00.000Z");

    // Act — a stale anchor on the 23rd must not survive, and UTC's 25th is not today
    const days = specificDayChoices("America/Indianapolis", "2026-10-23", 3, evening);

    // Assert
    assert.deepEqual(days, ["2026-10-24", "2026-10-25", "2026-10-26"]);
  });
});

describe("edit specific day choices", () => {
  it("offers upcoming days on an existing event so a new day can be added", () => {
    // Arrange
    const windowDays = ["2026-11-01", "2026-11-02", "2026-11-03"];

    // Act
    const days = editSpecificDayChoices(windowDays, ["2026-11-05"], ["2026-11-05"], "2026-11-01");

    // Assert — Nov 5 stays, and Nov 1–3 are new choices
    assert.deepEqual(days, ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-05"]);
  });

  it("keeps a checked day that sits outside the upcoming window", () => {
    // Arrange / Act
    const days = editSpecificDayChoices(
      ["2026-11-01", "2026-11-02"],
      ["2026-12-24"],
      ["2026-12-24", "2026-12-25"],
      "2026-11-01",
    );

    // Assert
    assert.deepEqual(days, ["2026-11-01", "2026-11-02", "2026-12-24", "2026-12-25"]);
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

describe("mergeConsecutiveBestSlots", () => {
  function row(slotKey: string, score: number, names: string[]): SlotOverlap {
    return {
      slotKey,
      score,
      count: score,
      yesCount: names.length,
      maybeCount: 0,
      noCount: 0,
      unansweredCount: 0,
      yesNames: names,
      maybeNames: [],
      noNames: [],
      unansweredNames: [],
      names,
      everyoneCanAttend: true,
      everyoneYes: true,
      organizerLabel: slotKey,
    };
  }

  it("joins touching hours when the same people have the same score", () => {
    // Arrange
    const slots = [
      row("2026-11-24T11:00", 2, ["田中", "佐藤"]),
      row("2026-11-24T10:00", 2, ["田中", "佐藤"]),
    ];

    // Act
    const windows = mergeConsecutiveBestSlots(slots, 60);

    // Assert — one 10:00–12:00 block, score stays 2, confirm key is the start
    assert.equal(windows.length, 1);
    assert.equal(windows[0]?.slotKey, "2026-11-24T10:00");
    assert.equal(windows[0]?.spanMinutes, 120);
    assert.equal(windows[0]?.score, 2);
  });

  it("keeps a lower score as its own row", () => {
    // Arrange
    const slots = [
      row("2026-10-28T18:00", 2, ["田中"]),
      row("2026-10-28T19:00", 1, ["田中"]),
    ];

    // Act
    const windows = mergeConsecutiveBestSlots(slots, 60);

    // Assert
    assert.deepEqual(
      windows.map((slot) => slot.slotKey),
      ["2026-10-28T18:00", "2026-10-28T19:00"],
    );
    assert.equal(windows[0]?.spanMinutes, 60);
  });

  it("does not join the same score when the names differ", () => {
    // Arrange
    const slots = [
      row("2026-11-24T10:00", 1, ["田中"]),
      row("2026-11-24T11:00", 1, ["佐藤"]),
    ];

    // Act
    const windows = mergeConsecutiveBestSlots(slots, 60);

    // Assert
    assert.equal(windows.length, 2);
  });

  it("uses the merged span when the confirmed key is the start of that block", () => {
    // Arrange
    const slots = [
      row("2026-11-24T10:00", 2, ["田中", "佐藤"]),
      row("2026-11-24T11:00", 2, ["田中", "佐藤"]),
    ];

    // Act
    const span = confirmedWindowSpan(slots, 60, "2026-11-24T10:00");
    const other = confirmedWindowSpan(slots, 60, "2026-11-24T11:00");

    // Assert — the stored key is 10:00, and 11:00 alone is not a window start
    assert.equal(span, 120);
    assert.equal(other, 60);
  });
});

describe("formatClockMinutes", () => {
  it("formats 24:00 for the exclusive end of a full-day window", () => {
    // Arrange / Act / Assert
    assert.equal(formatClockMinutes(9 * 60 + 30), "09:30");
    assert.equal(formatClockMinutes(1440), "24:00");
  });
});

describe("slot length edges", () => {
  it("keeps the chosen length for individual clocks and for a pre-migration hourly event", () => {
    // Arrange
    const clocks: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "datetimes",
      timeStart: 0,
      timeEnd: 24,
      slotDurationMinutes: 30,
    };

    // Act / Assert — a short window must not clip these modes
    assert.equal(resolveSlotDuration(clocks), 30);
    assert.equal(resolveSlotDuration(hourlyLegacy), 60);
  });

  it("uses 60 minutes when the stored length is missing, zero, or not a number", () => {
    // Arrange
    const window: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-10-19",
      rangeEnd: "2026-10-19",
      timeStart: 9,
      timeEnd: 12,
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 12 * 60,
    };

    // Act / Assert
    assert.equal(resolveSlotDuration({ ...window, slotDurationMinutes: null }), 60);
    assert.equal(resolveSlotDuration({ ...window, slotDurationMinutes: 0 }), 60);
    assert.equal(resolveSlotDuration({ ...window, slotDurationMinutes: Number.NaN }), 60);
  });

  it("returns the chosen length unchanged when the window or the length is not positive", () => {
    // Arrange / Act / Assert
    assert.equal(durationThatFitsWindow(12 * 60, 12 * 60, 60), 60);
    assert.equal(durationThatFitsWindow(9 * 60, 18 * 60, 0), 0);
  });

  it("falls back to 09:00 and 60 minutes when the start or the length is not a preset", () => {
    // Arrange / Act / Assert
    assert.equal(defaultTimeEndMinutes(Number.NaN, 30), 9 * 60 + 30);
    assert.equal(defaultTimeEndMinutes(9 * 60, 45), 10 * 60);
    assert.equal(defaultTimeEndMinutes(0, 90), 90);
    assert.equal(defaultTimeEndMinutes(0, 120), 120);
  });

  it("reads a missing minute window from the legacy hour columns", () => {
    // Arrange
    const config: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-10-19",
      rangeEnd: "2026-10-19",
      timeStart: 9,
      timeEnd: 12,
      slotDurationMinutes: 60,
    };

    // Act
    const keys = generateSlotKeys(config);

    // Assert — 9 and 12 are hours, not minutes
    assert.deepEqual(keys, ["2026-10-19T09:00", "2026-10-19T10:00", "2026-10-19T11:00"]);
  });
});

describe("parseSpecificDatetimes", () => {
  it("drops junk, non-strings, and hours past 23, and ignores a JSON value that is not a list", () => {
    // Arrange / Act
    const fromList = parseSpecificDatetimes([
      "2026-10-19T14:00",
      "2026-10-19T24:00",
      "nope",
      12,
      "2026-10-19T14:00",
      // A stored list can contain a number. The parser skips anything that is not text.
    ] as string[]);
    const brokenJson = parseSpecificDatetimes("{");
    const notAList = parseSpecificDatetimes("null");

    // Assert
    assert.deepEqual(fromList, ["2026-10-19T14:00"]);
    assert.deepEqual(brokenJson, []);
    assert.deepEqual(notAList, []);
  });
});

describe("added and removed slots", () => {
  it("hides a removed hour, keeps a later addition, and skips keys that are already on the grid", () => {
    // Arrange — legacy T09–T11, with T10 removed and T12 added twice
    const config: EventSlotConfig = {
      ...hourlyLegacy,
      removedSlots: JSON.stringify(["2026-10-19T10", "nope", 4]),
      addedSlots: JSON.stringify([
        { slotKey: "2026-10-19T09", addedAt: "2026-10-01T00:00:00.000Z" },
        { slotKey: "2026-10-19T10", addedAt: "2026-10-02T00:00:00.000Z" },
        { slotKey: "2026-10-19T12", addedAt: "2026-10-03T00:00:00.000Z" },
        { slotKey: "2026-10-19T12", addedAt: "2026-10-04T00:00:00.000Z" },
        { slotKey: "bad", addedAt: "2026-10-03T00:00:00.000Z" },
        { slotKey: "2026-10-19T13", addedAt: "not-a-date" },
        null,
        { slotKey: 1, addedAt: "2026-10-03T00:00:00.000Z" },
        { addedAt: "2026-10-03T00:00:00.000Z" },
      ]),
    };

    // Act
    const keys = generateSlotKeys(config);
    const addedAt = addedAtForSlots(config, ["2026-10-19T12"]);

    // Assert — T10 stays hidden, T09 is not reported once it is off the asked list, and the later T12 wins
    assert.deepEqual(keys, ["2026-10-19T09", "2026-10-19T11", "2026-10-19T12"]);
    assert.deepEqual(addedAt, { "2026-10-19T12": "2026-10-04T00:00:00.000Z" });
    assert.deepEqual(parseAddedSlots("{"), []);
    assert.deepEqual(parseAddedSlots({} as never), []);
    assert.deepEqual(parseRemovedSlots("["), []);
    assert.deepEqual(
      parseRemovedSlots(["2026-10-19T09", "2026-10-19T09", "nope"]),
      ["2026-10-19T09"],
    );
  });

  it("orders an earlier calendar day before a later one", () => {
    // Arrange / Act / Assert
    assert.equal(compareSlotKeys("2026-10-18T23:30", "2026-10-19T00:00"), -1);
    assert.equal(compareSlotKeys("2026-10-19T00:00", "2026-10-18T23:30"), 1);
    assert.equal(compareSlotKeys("2026-10-19T09:00", "2026-10-19T10:30"), -1);
    assert.equal(compareSlotKeys("2026-10-19T10:00", "2026-10-19T10:30"), -30);
  });
});

describe("create slot failure edges", () => {
  const oneHour: EventSlotConfig = {
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart: "2026-10-19",
    rangeEnd: "2026-10-19",
    timeStart: 9,
    timeEnd: 10,
    slotDurationMinutes: 60,
    timeStartMinutes: 9 * 60,
    timeEndMinutes: 10 * 60,
  };
  const farFuture = new Date("2099-01-01T00:00:00.000Z");

  it("says dates are required when the grid is empty or the day list cannot be read", () => {
    // Arrange
    const noClocks: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "datetimes",
      specificDatetimes: "[]",
      timeStart: 0,
      timeEnd: 24,
    };
    const brokenDays: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "specific",
      specificDays: "{",
      timeStart: 9,
      timeEnd: 12,
      slotDurationMinutes: 60,
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 12 * 60,
    };

    // Act / Assert
    assert.equal(createSlotFailure(noClocks, farFuture), "dates_required");
    assert.equal(emptyCandidateReason({ ...noClocks, dateMode: "fixed", specificDatetimes: "[]" }), "dates_required");
    assert.equal(createSlotFailure(brokenDays, farFuture), "dates_required");
    assert.equal(emptyCandidateReason(brokenDays), "dates_required");
  });

  it("says dates are required when the chosen days can still hold the slot", () => {
    // Arrange — 45 is not a preset, so the reason uses the stored positive length
    const openDay: EventSlotConfig = {
      ...oneHour,
      timeEnd: 12,
      timeEndMinutes: 12 * 60,
      slotDurationMinutes: 45,
    };
    const backwards: EventSlotConfig = {
      ...oneHour,
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 9 * 60,
    };

    // Act / Assert
    assert.equal(emptyCandidateReason(openDay), "dates_required");
    assert.equal(emptyCandidateReason(backwards), "dates_required");
    assert.equal(createSlotFailure(backwards, farFuture), "dates_required");
  });

  it("treats a clock the zone cannot place as still open, so a past day is not times_passed", () => {
    // Arrange
    const impossibleDay: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "datetimes",
      specificDatetimes: JSON.stringify(["2026-02-31T10:00"]),
      timeStart: 0,
      timeEnd: 24,
    };
    const hourPast23: EventSlotConfig = {
      ...oneHour,
      addedSlots: [{ slotKey: "2026-10-19T24:00", addedAt: "2026-10-01T00:00:00.000Z" }],
    };
    const minutePast59: EventSlotConfig = {
      ...oneHour,
      addedSlots: [{ slotKey: "2026-10-19T10:99", addedAt: "2026-10-01T00:00:00.000Z" }],
    };

    // Act / Assert — Tokyo in 2099 has ended; a bad zone or a bad key has not
    assert.equal(createSlotFailure(oneHour, farFuture), "times_passed");
    assert.equal(createSlotFailure(impossibleDay, farFuture), null);
    assert.equal(createSlotFailure(hourPast23, farFuture), null);
    assert.equal(createSlotFailure(minutePast59, farFuture), null);
    assert.equal(createSlotFailure({ ...oneHour, organizerTimezone: "Not/AZone" }, farFuture), null);
    assert.equal(createSlotFailure({ ...oneHour, organizerTimezone: "Foo/Bar" }, farFuture), null);
  });

  it("counts a negative start as open because that key is not a real clock", () => {
    // Arrange
    const config: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-10-19",
      rangeEnd: "2026-10-19",
      timeStart: 0,
      timeEnd: 1,
      slotDurationMinutes: 30,
      timeStartMinutes: -30,
      timeEndMinutes: 60,
    };

    // Act
    const keys = generateSlotKeys(config);

    // Assert
    assert.equal(keys[0], "2026-10-19T-1:-30");
    assert.equal(createSlotFailure(config, farFuture), null);
  });

  it("uses the event length for an added key that is not one of the decided blocks", () => {
    // Arrange — 09:00–11:00 JST has ended by 21:00; 22:00–24:00 has not
    const now = new Date("2026-10-28T12:00:00.000Z");
    const ended: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "fixed",
      specificDatetimes: JSON.stringify(["2026-10-28T09:00/11:00"]),
      timeStart: 9,
      timeEnd: 11,
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 11 * 60,
      slotDurationMinutes: 120,
    };
    const withLater: EventSlotConfig = {
      ...ended,
      addedSlots: [{ slotKey: "2026-10-28T22:00", addedAt: "2026-10-01T00:00:00.000Z" }],
    };

    // Act / Assert
    assert.equal(createSlotFailure(ended, now), "times_passed");
    assert.equal(createSlotFailure(withLater, now), null);
    assert.equal(generateSlotKeys(withLater).includes("2026-10-28T22:00"), true);
  });
});

describe("calendar helpers", () => {
  it("returns a non-date unchanged and an empty list when the count is not positive", () => {
    // Arrange / Act / Assert
    assert.equal(addCalendarDays("not-a-date", 3), "not-a-date");
    assert.deepEqual(listCalendarDays("2026-10-25", 0), []);
    assert.equal(isCalendarDay("2026-10-19"), true);
    assert.equal(isCalendarDay("nope"), false);
  });

  it("keeps a range start that is still today or later", () => {
    // Arrange — noon in Indianapolis on 2026-10-25
    const noon = new Date("2026-10-25T16:00:00.000Z");

    // Act
    const days = specificDayChoices("America/Indianapolis", "2026-10-26", 2, noon);

    // Assert
    assert.deepEqual(days, ["2026-10-26", "2026-10-27"]);
  });

  it("drops a saved day before today unless it is still checked", () => {
    // Arrange / Act
    const days = editSpecificDayChoices(
      ["2026-11-02"],
      ["2026-10-01", "2026-10-02"],
      ["2026-10-02"],
      "2026-11-01",
    );

    // Assert
    assert.deepEqual(days, ["2026-10-02", "2026-11-02"]);
  });

  it("uses the UTC day when the zone name cannot be resolved", () => {
    // Arrange / Act
    const day = calendarDateInTimeZone("Foo/Bar", new Date("2026-10-28T00:00:00.000Z"));

    // Assert
    assert.equal(day, "2026-10-28");
  });

  it("moves to tomorrow when the start clock cannot be placed in the zone", () => {
    // Arrange
    const midnight = new Date("2026-11-15T00:00:00.000Z");

    // Act / Assert — both an invalid date and a throwing zone have no start instant
    assert.equal(defaultCreateDate("Not/AZone", midnight, 9 * 60), "2026-11-16");
    assert.equal(defaultCreateDate("Foo/Bar", midnight, 9 * 60), "2026-11-16");
  });

  it("treats a non-finite start as 09:00", () => {
    // Arrange — 08:30 in Tokyo, before the fallback 09:00
    const early = new Date("2026-11-14T23:30:00.000Z");

    // Act / Assert
    assert.equal(defaultCreateDate("Asia/Tokyo", early, Number.NaN), "2026-11-15");
  });
});

describe("timezone labels", () => {
  it("inserts one extra zone and drops blank extras", () => {
    // Arrange / Act
    const single = timezoneSelectOptions("Pacific/Honolulu");
    const blanks = timezoneSelectOptions([null, undefined, ""]);

    // Assert
    assert.equal(single[0]?.value, "Pacific/Honolulu");
    assert.equal(single[0]?.label, "Honolulu");
    assert.equal(blanks[0]?.value, "Asia/Tokyo");
    assert.equal(blanks.some((option) => option.value === ""), false);
  });

  it("uses the runtime zone, and Tokyo when that lookup fails or is blank", () => {
    // Arrange
    const Original = Intl.DateTimeFormat;

    // Act / Assert
    assert.equal(detectTimezone(), "UTC");

    Intl.DateTimeFormat = function DateTimeFormat() {
      return { resolvedOptions: () => ({ timeZone: "" }) };
    } as unknown as typeof Intl.DateTimeFormat;
    try {
      assert.equal(detectTimezone(), "Asia/Tokyo");
    } finally {
      Intl.DateTimeFormat = Original;
    }

    Intl.DateTimeFormat = function DateTimeFormat() {
      throw new Error("no intl");
    } as unknown as typeof Intl.DateTimeFormat;
    try {
      assert.equal(detectTimezone(), "Asia/Tokyo");
    } finally {
      Intl.DateTimeFormat = Original;
    }
  });
});

describe("half-hour clocks", () => {
  it("lists every half hour and appends 24:00 when the window end needs it", () => {
    // Arrange / Act
    const clocks = listHalfHourMinutes();
    const withEnd = listHalfHourMinutes(true);

    // Assert
    assert.deepEqual(clocks.slice(0, 3), [0, 30, 60]);
    assert.equal(clocks.at(-1), 1410);
    assert.equal(clocks.length, 48);
    assert.equal(withEnd.at(-1), 1440);
    assert.equal(withEnd.length, 49);
  });

  it("returns the start when the length is not positive or the clock cannot be read", () => {
    // Arrange / Act / Assert
    assert.equal(formatClockRange("10:00", 0), "10:00");
    assert.equal(formatClockRange("noon", 60), "noon");
  });

  it("turns a minute window into the hour columns stored on the event", () => {
    // Arrange / Act
    const hours = hoursFromMinuteWindow(10 * 60 + 30, 12 * 60);

    // Assert
    assert.deepEqual(hours, { timeStart: 10, timeEnd: 12 });
  });
});

describe("viewer groups", () => {
  it("groups two slots that fall on the same viewer day", () => {
    // Arrange
    const slots = getDisplaySlots(
      ["2026-10-19T09:00", "2026-10-19T10:00"],
      "Asia/Tokyo",
      "Asia/Tokyo",
    );

    // Act
    const groups = groupSlotsByViewerDate(slots);

    // Assert
    assert.equal(groups.size, 1);
    assert.equal(groups.get("2026-10-19")?.length, 2);
    assert.equal(groups.get("2026-10-19")?.[1]?.slotKey, "2026-10-19T10:00");
  });

  it("formats a ranked slot from the zone when the heatmap has no row for it", () => {
    // Arrange / Act
    const label = bestTimeLabel([], "2026-10-28T17:00", "America/New_York", "Asia/Tokyo");

    // Assert
    assert.equal(label, "2026-10-29 06:00 (Asia/Tokyo)");
  });
});

describe("overlap edges", () => {
  it("counts a later addition as unanswered and a response with no marks as no", () => {
    // Arrange
    const overlaps = computeOverlap(
      ["2026-11-02T19:00"],
      [
        {
          displayName: "田中",
          answers: {},
          createdAt: "2026-10-01T00:00:00.000Z",
        },
        { displayName: "佐藤" },
      ],
      "Asia/Tokyo",
      { "2026-11-02T19:00": "2026-10-26T00:00:00.000Z" },
    );

    // Act
    const slot = overlaps[0];

    // Assert
    assert.equal(slot?.unansweredCount, 1);
    assert.deepEqual(slot?.unansweredNames, ["田中"]);
    assert.equal(slot?.noCount, 1);
    assert.deepEqual(slot?.noNames, ["佐藤"]);
    assert.equal(slot?.score, 0);
  });

  it("breaks a score tie by yes count, then by the earlier slot key", () => {
    // Arrange
    const overlaps = [
      overlap("2026-10-19T11:00", 1, 1),
      overlap("2026-10-19T09:00", 1, 1),
      overlap("2026-10-19T10:00", 1, 0),
      overlap("2026-10-19T12:00", 2, 1),
      overlap("2026-10-19T08:00", 0, 0),
    ];

    // Act
    const best = getBestSlots(overlaps, 5).map((slot) => slot.slotKey);

    // Assert — score 0 is dropped; equal scores prefer more yes, then the earlier key
    assert.deepEqual(best, [
      "2026-10-19T12:00",
      "2026-10-19T09:00",
      "2026-10-19T11:00",
      "2026-10-19T10:00",
    ]);
  });
});

function overlap(slotKey: string, score: number, yesCount: number): SlotOverlap {
  return {
    slotKey,
    score,
    count: score,
    yesCount,
    maybeCount: 0,
    noCount: 0,
    unansweredCount: 0,
    yesNames: [],
    maybeNames: [],
    noNames: [],
    unansweredNames: [],
    names: [],
    everyoneCanAttend: false,
    everyoneYes: false,
    organizerLabel: slotKey,
  };
}

describe("merged windows", () => {
  function row(slotKey: string, score: number, names: string[]): SlotOverlap {
    return {
      ...overlap(slotKey, score, names.length),
      yesNames: names,
      names,
      everyoneCanAttend: true,
      everyoneYes: true,
    };
  }

  it("uses 60 minutes when the slot length is not positive", () => {
    // Arrange
    const slots = [row("2026-11-24T10:00", 2, ["田中"])];

    // Act
    const windows = mergeConsecutiveBestSlots(slots, 0);
    const span = confirmedWindowSpan(slots, 0, null);

    // Assert
    assert.equal(windows[0]?.spanMinutes, 60);
    assert.equal(span, 60);
  });

  it("keeps a stored span when it is positive and ignores a negative one", () => {
    // Arrange
    const longer = { ...row("2026-11-24T10:00", 2, ["田中"]), spanMinutes: 90 };
    const negative = { ...row("2026-11-24T11:00", 1, ["佐藤"]), spanMinutes: -15 };

    // Act
    const kept = mergeConsecutiveBestSlots([longer], 60);
    const ignored = mergeConsecutiveBestSlots([negative], 60);

    // Assert
    assert.equal(kept[0]?.spanMinutes, 90);
    assert.equal(ignored[0]?.spanMinutes, 60);
  });

  it("does not join keys that share a wall clock or a different number of names", () => {
    // Arrange
    const sameClock = [
      row("2026-11-24T10:00", 1, ["田中"]),
      row("2026-11-24T10", 1, ["佐藤"]),
    ];
    const differentLength = [
      row("2026-11-24T10:00", 1, ["田中"]),
      row("2026-11-24T11:00", 1, ["田中", "佐藤"]),
    ];
    const unreadable = [
      row("", 1, ["田中"]),
      row("not-a-dateT10:00", 1, ["田中"]),
      row("2026-11-24T10:00", 1, ["田中"]),
    ];

    // Act
    const clocks = mergeConsecutiveBestSlots(sameClock, 60).map((slot) => slot.slotKey);
    const names = mergeConsecutiveBestSlots(differentLength, 60);
    const invalid = mergeConsecutiveBestSlots(unreadable, 60).map((slot) => slot.slotKey);

    // Assert
    assert.deepEqual(clocks, ["2026-11-24T10", "2026-11-24T10:00"]);
    assert.equal(names.length, 2);
    assert.deepEqual(invalid, ["", "2026-11-24T10:00", "not-a-dateT10:00"]);
  });
});

describe("heatmap colors", () => {
  it("uses the empty slate color when the score or the busiest cell is zero", () => {
    // Arrange / Act / Assert
    const empty = "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400";
    assert.equal(heatmapClass(0, 4), empty);
    assert.equal(heatmapClass(2, 0), empty);
  });

  it("steps the green from the busiest cell down to a faint cell", () => {
    // Arrange / Act / Assert
    assert.equal(heatmapClass(4, 5), "bg-emerald-600 text-white");
    assert.equal(
      heatmapClass(3, 5),
      "bg-emerald-500 text-white dark:bg-emerald-800 dark:text-white",
    );
    assert.equal(
      heatmapClass(2, 5),
      "bg-emerald-400 text-emerald-950 dark:bg-emerald-900/80 dark:text-emerald-50",
    );
    assert.equal(
      heatmapClass(1, 5),
      "bg-emerald-200 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-50",
    );
    assert.equal(
      heatmapClass(1, 10),
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-50",
    );
    assert.equal(formatScore(3), "3");
  });

  it("paints a confirmed row and a maybe-only full row differently from a partial row", () => {
    // Arrange
    const partial = { everyoneYes: false, everyoneCanAttend: false };
    const maybe = { everyoneYes: false, everyoneCanAttend: true };

    // Act / Assert
    assert.equal(
      recommendationSurface(partial, true),
      "border-emerald-500 bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-950/50",
    );
    assert.equal(
      recommendationSurface(maybe),
      "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30",
    );
    assert.equal(
      heatmapFillClass(1, 1, maybe),
      "bg-amber-100 text-amber-950 dark:bg-amber-950/50 dark:text-amber-50",
    );
    assert.equal(
      heatmapFillClass(1, 1, { everyoneYes: true, everyoneCanAttend: true }),
      "bg-emerald-600 text-white",
    );
    assert.equal(
      heatmapFillClass(0, 1, null),
      "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
    );
  });

  it("treats equal scores as a tie and names slots nobody marked", () => {
    // Arrange
    const tied = [
      { score: 1, yesCount: 1 },
      { score: 1, yesCount: 1 },
    ];
    const unique = [
      { score: 2, yesCount: 2 },
      { score: 1, yesCount: 1 },
    ];
    const sameScoreFewerYes = [
      { score: 1, yesCount: 1 },
      { score: 1, yesCount: 0 },
    ];
    const overlaps = [
      {
        slotKey: "2026-12-14T10:00",
        yesCount: 0,
        maybeCount: 0,
        noCount: 0,
        unansweredCount: 1,
      },
      {
        slotKey: "2026-12-08T10:00",
        yesCount: 1,
        maybeCount: 0,
        noCount: 0,
        unansweredCount: 0,
      },
      {
        slotKey: "2026-12-09T10:00",
        yesCount: 0,
        maybeCount: 1,
        noCount: 0,
        unansweredCount: 0,
      },
      {
        slotKey: "2026-12-10T10:00",
        yesCount: 0,
        maybeCount: 0,
        noCount: 1,
        unansweredCount: 0,
      },
      {
        slotKey: "2026-12-11T10:00",
        yesCount: 0,
        maybeCount: 0,
        noCount: 0,
        unansweredCount: 0,
      },
    ];

    // Act / Assert
    assert.equal(bestWindowsAreTied(tied), true);
    assert.equal(bestWindowsAreTied(unique), false);
    assert.equal(bestWindowsAreTied(sameScoreFewerYes), false);
    assert.equal(bestWindowsAreTied([]), false);
    assert.equal(bestWindowsAreTied([{ score: 1, yesCount: 1 }]), false);
    assert.deepEqual(untouchedSlotKeys(overlaps), ["2026-12-14T10:00"]);
    assert.deepEqual(untouchedSlotKeys([]), []);
    assert.deepEqual(
      attendanceTotals({
        yesCount: 1,
        maybeCount: 0,
        noCount: 0,
        unansweredCount: 0,
        responseCount: 1,
        everyoneYes: true,
      }),
      { count: 1, total: 1 },
    );
    assert.deepEqual(
      attendanceTotals({
        yesCount: 1,
        maybeCount: 1,
        everyoneYes: false,
      }),
      { count: 2, total: 2 },
    );
    assert.equal(
      attendanceTotals({
        yesCount: 0,
        maybeCount: 0,
        noCount: 0,
        unansweredCount: 0,
        responseCount: 0,
        everyoneYes: false,
      }),
      null,
    );
  });

  it("outlines a cell only when everyone answered yes", () => {
    // Arrange / Act / Assert
    assert.equal(heatmapOutline({ everyoneYes: true }), true);
    assert.equal(heatmapOutline({ everyoneYes: false }), false);
    assert.equal(heatmapOutline(null), false);
  });
});
