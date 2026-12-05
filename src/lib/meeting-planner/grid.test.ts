import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { dayLengthNote, dstNoticeText, overlapLine } from "@/lib/meeting-planner/copy";
import { buildMeetingGrid } from "@/lib/meeting-planner/grid";
import {
  addZone,
  defaultZones,
  parsePlannerSearch,
  plannerCreateHref,
  plannerHref,
  plannerPairHref,
  plannerShareUrl,
  removeZone,
  replaceZone,
  searchParamsToString,
  zoneChoices,
} from "@/lib/meeting-planner/query";
import {
  addCalendarDays,
  calendarDayDiff,
  dstChangeWithinLookahead,
  startOfLocalDay,
  zonedParts,
} from "@/lib/meeting-planner/time";
import { parseCreatePrefill } from "@/lib/create-prefill";

const NOW = new Date("2026-10-22T15:00:00Z");

describe("meeting grid on a daylight-saving day", () => {
  it("repeats 01:00 in London when Europe ends daylight saving on 2026-10-25", () => {
    // Arrange
    const date = "2026-10-25";

    // Act
    const grid = buildMeetingGrid({ date, timeZones: ["Europe/London", "Asia/Tokyo"] });
    const oneAm = grid.slots.filter((slot) => slot.cities[0]?.clock === "01:00");

    // Assert — fall back: 25 real hours, BST then GMT for the repeated hour
    assert.equal(grid.slots.length, 25);
    assert.equal(grid.slots[0]?.instant.toISOString(), "2026-10-24T23:00:00.000Z");
    assert.equal(grid.slots[0]?.cities[0]?.offsetMinutes, 60);
    assert.equal(oneAm.length, 2);
    assert.equal(oneAm[0]?.instant.toISOString(), "2026-10-25T00:00:00.000Z");
    assert.equal(oneAm[0]?.cities[0]?.offsetMinutes, 60);
    assert.equal(oneAm[1]?.instant.toISOString(), "2026-10-25T01:00:00.000Z");
    assert.equal(oneAm[1]?.cities[0]?.offsetMinutes, 0);
    assert.equal(grid.slots[3]?.cities[0]?.clock, "02:00");
    assert.equal(grid.slots[3]?.cities[0]?.offsetMinutes, 0);
    assert.equal(grid.slots.at(-1)?.instant.toISOString(), "2026-10-25T23:00:00.000Z");
    assert.equal(grid.notices[0]?.timeZone, "Europe/London");
    assert.equal(grid.notices[0]?.at.toISOString(), "2026-10-25T01:00:00.000Z");
    assert.equal(grid.notices[0]?.previousOffsetMinutes, 60);
    assert.equal(grid.notices[0]?.nextOffsetMinutes, 0);
    assert.equal(
      grid.notices.some((notice) => notice.timeZone === "Asia/Tokyo"),
      false,
    );
  });

  it("repeats 01:00 in New York when US daylight saving ends on 2026-11-01", () => {
    // Arrange
    const date = "2026-11-01";

    // Act
    const grid = buildMeetingGrid({ date, timeZones: ["America/New_York", "Europe/London"] });
    const oneAm = grid.slots.filter((slot) => slot.cities[0]?.clock === "01:00");

    // Assert — EDT (UTC−4) then EST (UTC−5)
    assert.equal(grid.slots.length, 25);
    assert.equal(grid.slots[0]?.instant.toISOString(), "2026-11-01T04:00:00.000Z");
    assert.equal(grid.slots[0]?.cities[0]?.offsetMinutes, -240);
    assert.equal(oneAm.length, 2);
    assert.equal(oneAm[0]?.instant.toISOString(), "2026-11-01T05:00:00.000Z");
    assert.equal(oneAm[0]?.cities[0]?.offsetMinutes, -240);
    assert.equal(oneAm[1]?.instant.toISOString(), "2026-11-01T06:00:00.000Z");
    assert.equal(oneAm[1]?.cities[0]?.offsetMinutes, -300);
    assert.equal(grid.slots[3]?.cities[0]?.clock, "02:00");
    assert.equal(grid.slots[3]?.cities[0]?.offsetMinutes, -300);
    assert.equal(grid.notices[0]?.at.toISOString(), "2026-11-01T06:00:00.000Z");
    assert.equal(grid.notices[0]?.previousOffsetMinutes, -240);
    assert.equal(grid.notices[0]?.nextOffsetMinutes, -300);
  });

  it("drops the missing hour when London springs forward on 2026-03-29", () => {
    // Arrange
    const date = "2026-03-29";

    // Act
    const grid = buildMeetingGrid({ date, timeZones: ["Europe/London"] });
    const clocks = grid.slots.map((slot) => slot.cities[0]?.clock);

    // Assert
    assert.equal(grid.slots.length, 23);
    assert.equal(clocks.includes("01:00"), false);
    assert.equal(grid.slots[0]?.instant.toISOString(), "2026-03-29T00:00:00.000Z");
    assert.equal(grid.slots[0]?.cities[0]?.offsetMinutes, 0);
    assert.equal(grid.slots[1]?.instant.toISOString(), "2026-03-29T01:00:00.000Z");
    assert.equal(grid.slots[1]?.cities[0]?.clock, "02:00");
    assert.equal(grid.slots[1]?.cities[0]?.offsetMinutes, 60);
  });
});

describe("meeting overlap", () => {
  it("marks 14:00–18:00 in London as the winter overlap with New York", () => {
    // Arrange
    const date = "2026-01-15";

    // Act
    const grid = buildMeetingGrid({
      date,
      timeZones: ["Europe/London", "America/New_York"],
    });

    // Assert — London 14–18 is New York 09–13, four real hours
    assert.equal(grid.slots.length, 24);
    assert.equal(grid.overlaps.length, 1);
    assert.equal(grid.overlaps[0]?.hours, 4);
    assert.equal(grid.overlaps[0]?.cities[0]?.startClock, "14:00");
    assert.equal(grid.overlaps[0]?.cities[0]?.endClock, "18:00");
    assert.equal(grid.overlaps[0]?.cities[1]?.startClock, "09:00");
    assert.equal(grid.overlaps[0]?.cities[1]?.endClock, "13:00");
    assert.equal(
      grid.slots.filter((slot) => slot.overlap).length,
      4,
    );
  });

  it("finds no 9-to-18 overlap for Tokyo, New York, and London in January", () => {
    // Arrange / Act
    const grid = buildMeetingGrid({
      date: "2026-01-15",
      timeZones: ["Asia/Tokyo", "America/New_York", "Europe/London"],
    });

    // Assert
    assert.equal(grid.overlaps.length, 0);
    assert.equal(grid.slots.every((slot) => slot.cities[0]?.offsetMinutes === 540), true);
  });

  it("treats Kolkata's 30-minute offset as inside 9:00 only from 9:30", () => {
    // Arrange / Act
    const grid = buildMeetingGrid({
      date: "2026-01-15",
      timeZones: ["Asia/Tokyo", "Asia/Kolkata"],
    });
    const overlapClocks = grid.slots
      .filter((slot) => slot.overlap)
      .map((slot) => slot.cities[0]?.clock);

    // Assert — Tokyo 13:00 is Kolkata 9:30; Tokyo 12:00 is Kolkata 8:30
    assert.deepEqual(overlapClocks, ["13:00", "14:00", "15:00", "16:00", "17:00"]);
    assert.equal(grid.overlaps.length, 1);
    assert.equal(grid.overlaps[0]?.cities[1]?.startClock, "09:30");
    assert.equal(grid.overlaps[0]?.cities[1]?.endClock, "14:30");
  });

  it("notes a London clock change two weeks out and stays quiet for Tokyo", () => {
    // Arrange / Act
    const soon = buildMeetingGrid({
      date: "2026-10-11",
      timeZones: ["Europe/London", "Asia/Tokyo"],
    });
    const earlier = buildMeetingGrid({
      date: "2026-10-10",
      timeZones: ["Europe/London"],
    });
    const afterUs = buildMeetingGrid({
      date: "2026-11-02",
      timeZones: ["America/New_York"],
    });

    // Assert — Oct 11 is 14 calendar days before the Oct 25 change; Oct 10 is not
    assert.equal(soon.notices.length, 1);
    assert.equal(soon.notices[0]?.at.toISOString(), "2026-10-25T01:00:00.000Z");
    assert.equal(earlier.notices.length, 0);
    assert.equal(afterUs.notices.length, 0);
  });

  it("notes New York on 2026-11-01 from October 27, after London has already changed", () => {
    // Arrange / Act
    const beforeBoth = buildMeetingGrid({
      date: "2026-10-20",
      timeZones: ["Asia/Tokyo", "America/New_York", "Europe/London"],
    });
    const afterLondon = buildMeetingGrid({
      date: "2026-10-27",
      timeZones: ["Asia/Tokyo", "America/New_York", "Europe/London"],
    });

    // Assert — Oct 20 still sees London on Oct 25 and New York on Nov 1; Oct 27 does not look backward
    assert.deepEqual(
      beforeBoth.notices.map((notice) => notice.timeZone),
      ["America/New_York", "Europe/London"],
    );
    assert.equal(
      beforeBoth.notices.find((notice) => notice.timeZone === "Europe/London")?.at.toISOString(),
      "2026-10-25T01:00:00.000Z",
    );
    assert.deepEqual(
      afterLondon.notices.map((notice) => notice.timeZone),
      ["America/New_York"],
    );
    assert.equal(
      afterLondon.notices[0]?.at.toISOString(),
      "2026-11-01T06:00:00.000Z",
    );
  });
});

describe("planner URL state", () => {
  it("defaults Japanese to Tokyo today and English to New York today", () => {
    // Arrange / Act
    const ja = parsePlannerSearch("", "ja", NOW);
    const en = parsePlannerSearch("", "en", NOW);

    // Assert — 15:00Z is already Oct 23 in Tokyo and still Oct 22 in New York
    assert.equal(ja.date, "2026-10-23");
    assert.deepEqual(ja.timeZones, ["Asia/Tokyo", "America/New_York", "Europe/London"]);
    assert.equal(en.date, "2026-10-22");
    assert.deepEqual(en.timeZones, ["America/New_York", "Europe/London", "Asia/Tokyo"]);
    assert.deepEqual(defaultZones("ja"), ja.timeZones);
  });

  it("keeps a shared date and drops invalid, duplicate, and extra zones", () => {
    // Arrange
    const search =
      "?date=2026-10-27&tz=Asia/Tokyo,Not/AZone,America/New_York,Asia/Tokyo,Europe/London,Asia/Singapore,Australia/Sydney,Pacific/Auckland";

    // Act
    const state = parsePlannerSearch(search, "ja", NOW);

    // Assert — five valid zones, first wins, the sixth catalog zone is cut
    assert.equal(state.date, "2026-10-27");
    assert.deepEqual(state.timeZones, [
      "Asia/Tokyo",
      "America/New_York",
      "Europe/London",
      "Asia/Singapore",
      "Australia/Sydney",
    ]);
    assert.equal(parsePlannerSearch("?date=2026-02-31&tz=Asia/Tokyo", "ja", NOW).date, "2026-10-23");
    assert.deepEqual(
      parsePlannerSearch("?tz=Asia/Tokyo", "ja", NOW).timeZones,
      defaultZones("ja"),
    );
  });

  it("writes the date and zones into a share link and a create link", () => {
    // Arrange
    const state = {
      date: "2026-10-27",
      timeZones: ["Asia/Tokyo", "America/New_York", "Europe/London"],
    };

    // Act
    const page = plannerHref("/ja/jisa/keisan", state, new URLSearchParams("internal=1"));
    const share = new URL(plannerShareUrl("https://autoki.app", "ja", state));
    const create = plannerCreateHref("ja", state.timeZones);
    const prefill = parseCreatePrefill(create.split("?")[1] ?? "");

    // Assert
    assert.equal(
      page,
      "/ja/jisa/keisan?date=2026-10-27&tz=Asia%2FTokyo%2CAmerica%2FNew_York%2CEurope%2FLondon&internal=1",
    );
    assert.equal(share.origin + share.pathname, "https://autoki.app/ja/jisa/keisan");
    assert.equal(share.searchParams.get("date"), "2026-10-27");
    assert.equal(share.searchParams.get("tz"), "Asia/Tokyo,America/New_York,Europe/London");
    assert.equal(share.searchParams.get("utm_source"), "copy");
    assert.equal(share.searchParams.get("utm_medium"), "share");
    assert.equal(share.searchParams.get("internal"), null);
    assert.equal(prefill.timezone, "Asia/Tokyo");
    assert.equal(prefill.withTimezone, "America/New_York");
    assert.equal(prefill.title, "東京 × ニューヨーク × ロンドン");
    assert.equal(create.includes("utm_source=planner"), true);
    assert.equal(create.includes("utm_medium=planner_cta"), true);
    assert.equal(plannerCreateHref("en", ["America/New_York", "Europe/London"]).startsWith("/create?"), true);
  });

  it("swaps cities instead of duplicating a zone, and will not go under two", () => {
    // Arrange
    const zones = ["Asia/Tokyo", "America/New_York", "Europe/London"];

    // Act
    const swapped = replaceZone(zones, 0, "Europe/London");
    const added = addZone(zones);
    const removed = removeZone(zones, 1);
    const stuck = removeZone(["Asia/Tokyo", "Europe/London"], 0);

    // Assert
    assert.deepEqual(swapped, ["Europe/London", "America/New_York", "Asia/Tokyo"]);
    assert.equal(added.length, 4);
    assert.equal(added[3], "Asia/Seoul");
    assert.deepEqual(removed, ["Asia/Tokyo", "Europe/London"]);
    assert.deepEqual(stuck, ["Asia/Tokyo", "Europe/London"]);
  });
});

describe("planner copy and city list", () => {
  it("names a daylight-saving change, a 25-hour day, and a one-hour overlap", () => {
    // Arrange
    const change = dstChangeWithinLookahead("Europe/London", "2026-10-20");
    const longDay = buildMeetingGrid({ date: "2026-10-25", timeZones: ["Europe/London", "Asia/Tokyo"] });
    const overlap = buildMeetingGrid({ date: "2026-06-15", timeZones: ["Europe/London", "Asia/Tokyo"] });
    assert.ok(change);
    assert.ok(overlap.overlaps[0]);

    // Act / Assert
    assert.equal(change.at.toISOString(), "2026-10-25T01:00:00.000Z");
    assert.equal(change.previousOffsetMinutes, 60);
    assert.equal(change.nextOffsetMinutes, 0);
    assert.equal(
      dstNoticeText("Europe/London", change, "ja"),
      "ロンドンは 2026年10月25日 1時 に標準時が切り替わり、UTC+1 から UTC+0 になります。",
    );
    assert.equal(
      dstNoticeText("Europe/London", change, "en"),
      "London changes clocks at Oct 25, 2026 01:00, from UTC+1 to UTC+0.",
    );
    assert.equal(
      dayLengthNote(longDay, "ja"),
      "ロンドンのこの日はサマータイムの切り替えで 25 時間あります。",
    );
    assert.equal(dayLengthNote(longDay, "en"), "Daylight saving makes this London date 25 hours long.");
    assert.equal(dayLengthNote(overlap, "en"), null);
    assert.equal(overlapLine(overlap.overlaps[0], "ja"), "ロンドン 09:00–10:00、東京 17:00–18:00");
    assert.equal(overlapLine(overlap.overlaps[0], "en"), "London 09:00–10:00, Tokyo 17:00–18:00");
  });

  it("keeps local midnight at hour 0 and counts an incomplete calendar date", () => {
    // Act
    const midnight = startOfLocalDay("Asia/Tokyo", "2026-10-25");
    const year = startOfLocalDay("Europe/London", "2026");
    const month = startOfLocalDay("Europe/London", "2026-10");

    // Assert
    assert.equal(midnight.toISOString(), "2026-10-24T15:00:00.000Z");
    assert.equal(zonedParts("Asia/Tokyo", midnight).hour, 0);
    assert.equal(year.toISOString(), "2026-01-01T00:00:00.000Z");
    assert.equal(month.toISOString(), "2026-09-30T23:00:00.000Z");
    assert.equal(calendarDayDiff("2026", "2026-10"), 273);
    assert.equal(calendarDayDiff("2026-10-05", "2026"), -277);
    assert.equal(addCalendarDays("2026", 1), "2026-01-02");
    assert.equal(addCalendarDays("2026-10", 0), "2026-10-01");
  });

  it("fills today when the date is missing and rejects years outside 1970–2100", () => {
    // Act / Assert
    assert.deepEqual(parsePlannerSearch("?date=1969-01-01", "ja", NOW), {
      date: "2026-10-23",
      timeZones: ["Asia/Tokyo", "America/New_York", "Europe/London"],
    });
    assert.deepEqual(parsePlannerSearch("date=2101-06-01", "en", NOW), {
      date: "2026-10-22",
      timeZones: ["America/New_York", "Europe/London", "Asia/Tokyo"],
    });
    assert.equal(parsePlannerSearch("?date=nope", "ja", NOW).date, "2026-10-23");
  });

  it("rejects a bad zone, a repeated zone, a missing row, and a full city list", () => {
    // Arrange
    const pair = ["Asia/Tokyo", "Europe/London"];
    const full = ["Asia/Tokyo", "America/New_York", "Europe/London", "Asia/Seoul", "Australia/Sydney"];

    // Act / Assert
    assert.deepEqual(replaceZone(pair, 0, "Not/AZone"), pair);
    assert.equal(replaceZone(pair, 0, "Asia/Tokyo"), pair);
    assert.equal(replaceZone(pair, 5, "Asia/Tokyo"), pair);
    assert.deepEqual(replaceZone(pair, 1, "America/New_York"), ["Asia/Tokyo", "America/New_York"]);
    assert.equal(addZone(full), full);
  });

  it("labels Los Angeles in English and Tokyo in Japanese", () => {
    // Act
    const english = zoneChoices("en").find((choice) => choice.timeZone === "America/Los_Angeles");
    const japanese = zoneChoices("ja").find((choice) => choice.timeZone === "Asia/Tokyo");

    // Assert
    assert.equal(english?.label, "Los Angeles / San Francisco");
    assert.equal(japanese?.label, "東京");
  });

  it("builds a share URL from an empty origin and a trailing slash", () => {
    // Act / Assert
    assert.equal(
      plannerShareUrl("", "en", { date: "2026-10-27", timeZones: ["America/New_York", "Europe/London"] }),
      "https://autoki.app/meeting-planner?date=2026-10-27&tz=America%2FNew_York%2CEurope%2FLondon&utm_source=copy&utm_medium=share",
    );
    assert.equal(
      plannerShareUrl("https://autoki.app/", "ja", {
        date: "2026-10-27",
        timeZones: ["Asia/Tokyo", "Europe/London"],
      }),
      "https://autoki.app/ja/jisa/keisan?date=2026-10-27&tz=Asia%2FTokyo%2CEurope%2FLondon&utm_source=copy&utm_medium=share",
    );
    assert.equal(
      plannerPairHref("ko", "Asia/Tokyo", "Europe/London"),
      "/meeting-planner?tz=Asia%2FTokyo%2CEurope%2FLondon",
    );
    assert.equal(
      searchParamsToString({ date: ["2026-10-27", "nope"], tz: "Asia/Tokyo", empty: undefined, blank: [""] }),
      "date=2026-10-27&tz=Asia%2FTokyo",
    );
  });
});
