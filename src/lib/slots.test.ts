import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bestTimeLabel,
  buildSlotKey,
  buildViewerSlotGrid,
  computeOverlap,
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
  heatmapFillClass,
  getDefaultDateRange,
  getDisplaySlots,
  hydrateStoredAnswers,
  isLegacyHourlyEvent,
  overlapAttendanceLabel,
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
