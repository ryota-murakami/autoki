import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  CREATE_STICKY_BAR_PX,
  createCandidateDaySpan,
  datesCoveredByStickyBar,
  nextComposerDefault,
  datetimesForSubmit,
  filledCreateCandidateDays,
  normalizeCreateRange,
} from "@/lib/create-dates";
import { readEventDraft } from "@/lib/event-draft";

const NOW = new Date("2026-11-01T00:00:00.000Z");

describe("create dates", () => {
  it("saves one day when a range has a start and no end", () => {
    // Arrange
    const startOnly = normalizeCreateRange("2026-12-03", "");
    const missingEnd = normalizeCreateRange("2026-12-03", null);
    const both = normalizeCreateRange("2026-12-03", "2026-12-05");

    // Assert
    assert.deepEqual(startOnly, { start: "2026-12-03", end: "2026-12-03" });
    assert.deepEqual(missingEnd, { start: "2026-12-03", end: "2026-12-03" });
    assert.deepEqual(both, { start: "2026-12-03", end: "2026-12-05" });
  });

  it("still rejects a range with no start, a fake end, or the end before the start", () => {
    // Arrange / Act
    const noStart = normalizeCreateRange("", "2026-12-03");
    const absent = normalizeCreateRange(null, "2026-12-03");
    const fakeEnd = normalizeCreateRange("2026-12-03", "2026-13-01");
    const reversed = normalizeCreateRange("2026-12-05", "2026-12-03");
    const saved = readEventDraft(
      {
        title: "打ち合わせ",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-12-05",
        rangeEnd: "2026-12-03",
        timeStartMinutes: 10 * 60,
        timeEndMinutes: 12 * 60,
        slotDurationMinutes: 60,
      },
      NOW,
    );

    // Assert
    assert.equal(noStart, null);
    assert.equal(absent, null);
    assert.equal(fakeEnd, null);
    assert.deepEqual(reversed, { start: "2026-12-05", end: "2026-12-03" });
    assert.deepEqual(saved, { ok: false, error: "dates_required" });
  });

  it("creates a one-day event from a start date when the end was left empty", () => {
    // Arrange / Act
    const saved = readEventDraft(
      {
        title: "打ち合わせ",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-12-03",
        timeStartMinutes: 10 * 60,
        timeEndMinutes: 12 * 60,
        slotDurationMinutes: 60,
      },
      NOW,
    );

    // Assert — one picked day is the whole range, not dates_required
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    assert.equal(saved.draft.rangeStart, "2026-12-03");
    assert.equal(saved.draft.rangeEnd, "2026-12-03");
    assert.deepEqual(saved.slotKeys, ["2026-12-03T10:00", "2026-12-03T11:00"]);
  });

  it("keeps the picked date and time when 追加 was not pressed", () => {
    // Arrange / Act
    const picked = datetimesForSubmit([], "2026-11-29", 10 * 60);
    const halfHour = datetimesForSubmit([], "2026-11-29", 10 * 60 + 30);

    // Assert — the field is the candidate, so submit is not dates_required
    assert.deepEqual(picked, ["2026-11-29T10:00"]);
    assert.deepEqual(halfHour, ["2026-11-29T10:30"]);
  });

  it("keeps an added list and does not append the date field again", () => {
    // Arrange
    const added = ["2026-11-30T15:00"];

    // Act
    const kept = datetimesForSubmit(added, "2026-12-01", 9 * 60);

    // Assert
    assert.deepEqual(kept, ["2026-11-30T15:00"]);
  });

  it("still has no datetime when the date field is empty or not a half hour", () => {
    // Arrange / Act / Assert
    assert.deepEqual(datetimesForSubmit([], "", 10 * 60), []);
    assert.deepEqual(datetimesForSubmit([], "2026-02-31", 10 * 60), []);
    assert.deepEqual(datetimesForSubmit([], "2026-11-29", 10 * 60 + 15), []);
    assert.deepEqual(datetimesForSubmit([], "2026-11-29", Number.NaN), []);
    assert.deepEqual(datetimesForSubmit([], "2026-11-29", -1), []);
  });

  it("lists the filled candidate days the title hint should name", () => {
    // Arrange
    const range = filledCreateCandidateDays({
      intent: "schedule",
      dateMode: "range",
      rangeStart: "2026-12-23",
      rangeEnd: "2026-12-25",
      excludedDays: ["2026-12-23"],
      specificDays: [],
      specificDatetimes: [],
      newDate: "2026-12-23",
      newTimeMinutes: 600,
    });
    const oneDay = filledCreateCandidateDays({
      intent: "schedule",
      dateMode: "range",
      rangeStart: "2026-12-23",
      rangeEnd: "",
      excludedDays: [],
      specificDays: [],
      specificDatetimes: [],
      newDate: "2026-12-23",
      newTimeMinutes: 600,
    });
    const specific = filledCreateCandidateDays({
      intent: "schedule",
      dateMode: "specific",
      rangeStart: "2026-12-23",
      rangeEnd: "2026-12-29",
      excludedDays: [],
      specificDays: ["2026-12-29", "2026-12-23", "2026-12-23", "not-a-day"],
      specificDatetimes: [],
      newDate: "2026-12-23",
      newTimeMinutes: 600,
    });
    const datetimes = filledCreateCandidateDays({
      intent: "schedule",
      dateMode: "datetimes",
      rangeStart: "2026-12-23",
      rangeEnd: "2026-12-29",
      excludedDays: [],
      specificDays: [],
      specificDatetimes: ["2026-12-29T10:00", "2026-12-23T11:00", "2026-12-23T15:00"],
      newDate: "2026-12-30",
      newTimeMinutes: 600,
    });
    const composer = filledCreateCandidateDays({
      intent: "schedule",
      dateMode: "datetimes",
      rangeStart: "2026-12-23",
      rangeEnd: "2026-12-29",
      excludedDays: [],
      specificDays: [],
      specificDatetimes: [],
      newDate: "2026-12-24",
      newTimeMinutes: 600,
    });

    // Assert — excluded ends move the span, and empty lists stay empty
    assert.deepEqual(range, ["2026-12-24", "2026-12-25"]);
    assert.deepEqual(oneDay, ["2026-12-23"]);
    assert.deepEqual(specific, ["2026-12-23", "2026-12-29"]);
    assert.deepEqual(datetimes, ["2026-12-23", "2026-12-29"]);
    assert.deepEqual(composer, ["2026-12-24"]);
    assert.deepEqual(
      filledCreateCandidateDays({
        intent: "fixed",
        dateMode: "range",
        rangeStart: "2026-12-23",
        rangeEnd: "2026-12-29",
        excludedDays: [],
        specificDays: [],
        specificDatetimes: [],
        newDate: "2026-12-23",
        newTimeMinutes: 600,
      }),
      [],
    );
    assert.deepEqual(
      filledCreateCandidateDays({
        intent: "schedule",
        dateMode: "fixed",
        rangeStart: "2026-12-23",
        rangeEnd: "2026-12-29",
        excludedDays: [],
        specificDays: [],
        specificDatetimes: [],
        newDate: "2026-12-23",
        newTimeMinutes: 600,
      }),
      [],
    );
    assert.deepEqual(
      filledCreateCandidateDays({
        intent: "schedule",
        dateMode: "range",
        rangeStart: "",
        rangeEnd: "2026-12-29",
        excludedDays: [],
        specificDays: [],
        specificDatetimes: [],
        newDate: "2026-12-23",
        newTimeMinutes: 600,
      }),
      [],
    );
    assert.deepEqual(
      filledCreateCandidateDays({
        intent: "schedule",
        dateMode: "range",
        rangeStart: "2026-12-23",
        rangeEnd: "2026-12-23",
        excludedDays: ["2026-12-23"],
        specificDays: [],
        specificDatetimes: [],
        newDate: "2026-12-23",
        newTimeMinutes: 600,
      }),
      [],
    );
    assert.deepEqual(
      filledCreateCandidateDays({
        intent: "schedule",
        dateMode: "specific",
        rangeStart: "2026-12-23",
        rangeEnd: "2026-12-29",
        excludedDays: [],
        specificDays: [],
        specificDatetimes: [],
        newDate: "2026-12-23",
        newTimeMinutes: 600,
      }),
      [],
    );
    assert.deepEqual(
      filledCreateCandidateDays({
        intent: "schedule",
        dateMode: "datetimes",
        rangeStart: "2026-12-23",
        rangeEnd: "2026-12-29",
        excludedDays: [],
        specificDays: [],
        specificDatetimes: [],
        newDate: "",
        newTimeMinutes: 600,
      }),
      [],
    );
  });

  it("returns the first and last filled candidate day", () => {
    // Arrange / Act / Assert
    assert.deepEqual(createCandidateDaySpan(["2026-12-29", "2026-12-23"]), {
      start: "2026-12-23",
      end: "2026-12-29",
    });
    assert.equal(createCandidateDaySpan([]), null);
  });

  it("hides the create bar when it would cover the day chips", () => {
    // Arrange — 1280×900 desktop, chips measured under the bar on 2026-11-25
    const covered = datesCoveredByStickyBar({ top: 841, bottom: 925 }, 900);
    const belowPhone = datesCoveredByStickyBar({ top: 1000, bottom: 1130 }, 844);
    const cleared = datesCoveredByStickyBar({ top: 200, bottom: 280 }, 900);

    // Assert
    assert.equal(CREATE_STICKY_BAR_PX, 132);
    assert.equal(covered, true);
    assert.equal(belowPhone, false);
    assert.equal(cleared, false);
  });

  it("starts the edit composer on the day after the last candidate, at the event start hour", () => {
    // Arrange
    const edit = {
      slotKeys: ["2027-01-08T19:00", "2027-01-15T19:00", "2027-01-15T20:00"],
      timeStartMinutes: 19 * 60,
    };

    // Act
    const next = nextComposerDefault(edit, "2026-12-28");
    const empty = nextComposerDefault({ slotKeys: [], timeStartMinutes: null }, "2026-12-28");
    const fromSlot = nextComposerDefault(
      { slotKeys: ["2027-01-15T18:00", "2027-01-15T20:00"], timeStartMinutes: null },
      "2026-12-28",
    );

    // Assert — 10:00 on a blank December day would ignore this January event
    assert.deepEqual(next, { date: "2027-01-16", minutes: 19 * 60 });
    assert.deepEqual(empty, { date: "2026-12-28", minutes: 10 * 60 });
    assert.deepEqual(fromSlot, { date: "2027-01-16", minutes: 18 * 60 });
  });
});
