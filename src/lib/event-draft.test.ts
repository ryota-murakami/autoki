import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { isTitleOnlyEdit, readEventDraft } from "./event-draft";

const NOW = new Date("2026-10-01T00:00:00.000Z");

function manyDatetimes(count: number): string[] {
  const keys: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const dayOffset = Math.floor(index / 48);
    const minuteOfDay = (index % 48) * 30;
    const hour = Math.floor(minuteOfDay / 60);
    const minute = minuteOfDay % 60;
    const date = new Date(Date.UTC(2027, 0, 1 + dayOffset)).toISOString().slice(0, 10);
    keys.push(
      `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    );
  }
  return keys;
}

describe("readEventDraft", () => {
  it("rejects a missing title, a title made only of control characters, and a title past 200 characters", () => {
    // Arrange
    const body = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range" as const,
      rangeStart: "2026-11-02",
      rangeEnd: "2026-11-02",
      timeStartMinutes: 10 * 60,
      timeEndMinutes: 11 * 60,
      slotDurationMinutes: 60,
    };

    // Act / Assert
    assert.deepEqual(readEventDraft(body, NOW), { ok: false, error: "title_required" });
    assert.deepEqual(readEventDraft({ ...body, title: "\n \u0000" }, NOW), {
      ok: false,
      error: "title_required",
    });
    assert.deepEqual(readEventDraft({ ...body, title: "A".repeat(201) }, NOW), {
      ok: false,
      error: "title_too_long",
    });
  });

  it("rejects a mode that is not range, specific, datetimes, or fixed", () => {
    // Arrange / Act
    const read = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "weekly",
        rangeStart: "2026-11-02",
        rangeEnd: "2026-11-02",
      },
      NOW,
    );

    // Assert
    assert.deepEqual(read, { ok: false, error: "dates_required" });
  });

  it("rejects a blank timezone, a timezone longer than 64 characters, and a timezone Intl cannot resolve", () => {
    // Arrange
    const body = {
      title: "Sync",
      dateMode: "range" as const,
      rangeStart: "2026-11-02",
      rangeEnd: "2026-11-02",
      timeStartMinutes: 10 * 60,
      timeEndMinutes: 11 * 60,
      slotDurationMinutes: 60,
    };

    // Act / Assert
    assert.deepEqual(readEventDraft(body, NOW), { ok: false, error: "dates_required" });
    assert.deepEqual(readEventDraft({ ...body, organizerTimezone: "   " }, NOW), {
      ok: false,
      error: "dates_required",
    });
    assert.deepEqual(readEventDraft({ ...body, organizerTimezone: "A".repeat(65) }, NOW), {
      ok: false,
      error: "timezone_invalid",
    });
    assert.deepEqual(readEventDraft({ ...body, organizerTimezone: "Foo/Bar" }, NOW), {
      ok: false,
      error: "timezone_invalid",
    });
  });

  it("saves a trimmed range, strips a control character from the title, and leaves maybe on", () => {
    // Arrange / Act
    const read = readEventDraft(
      {
        title: " Sync\u0007 up ",
        organizerTimezone: "  Asia/Tokyo  ",
        dateMode: "range",
        rangeStart: "2026-11-02",
        rangeEnd: "2026-11-03",
        timeStartMinutes: 10 * 60,
        timeEndMinutes: 12 * 60,
        slotDurationMinutes: 60,
      },
      NOW,
    );

    // Assert
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.draft.title, "Sync up");
    assert.equal(read.draft.organizerTimezone, "Asia/Tokyo");
    assert.equal(read.draft.dateMode, "range");
    assert.equal(read.draft.rangeStart, "2026-11-02");
    assert.equal(read.draft.rangeEnd, "2026-11-03");
    assert.equal(read.draft.specificDays, null);
    assert.equal(read.draft.specificDatetimes, null);
    assert.equal(read.draft.timeStart, 10);
    assert.equal(read.draft.timeEnd, 12);
    assert.equal(read.draft.slotDurationMinutes, 60);
    assert.equal(read.draft.timeStartMinutes, 10 * 60);
    assert.equal(read.draft.timeEndMinutes, 12 * 60);
    assert.equal(read.draft.allowMaybe, true);
    assert.deepEqual(read.slotKeys, [
      "2026-11-02T10:00",
      "2026-11-02T11:00",
      "2026-11-03T10:00",
      "2026-11-03T11:00",
    ]);
  });

  it("turns maybe off when the switch is false or 0", () => {
    // Arrange
    const body = {
      title: "Sync",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range" as const,
      rangeStart: "2026-11-02",
      rangeEnd: "2026-11-02",
      timeStartMinutes: 10 * 60,
      timeEndMinutes: 11 * 60,
      slotDurationMinutes: 60,
    };

    // Act
    const fromFalse = readEventDraft({ ...body, allowMaybe: false }, NOW);
    const fromZero = readEventDraft({ ...body, allowMaybe: 0 }, NOW);

    // Assert
    assert.equal(fromFalse.ok, true);
    assert.equal(fromZero.ok, true);
    if (!fromFalse.ok || !fromZero.ok) return;
    assert.equal(fromFalse.draft.allowMaybe, false);
    assert.equal(fromZero.draft.allowMaybe, false);
  });

  it("uses the hour fields when minutes are omitted, and 09:00–18:00 when both are omitted", () => {
    // Arrange / Act
    const fromHours = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-11-02",
        rangeEnd: "2026-11-02",
        timeStart: 10,
        timeEnd: 12,
        slotDurationMinutes: 60,
      },
      NOW,
    );
    const fromDefaults = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-11-02",
        rangeEnd: "2026-11-02",
        slotDurationMinutes: 60,
      },
      NOW,
    );

    // Assert
    assert.equal(fromHours.ok, true);
    assert.equal(fromDefaults.ok, true);
    if (!fromHours.ok || !fromDefaults.ok) return;
    assert.equal(fromHours.draft.timeStartMinutes, 10 * 60);
    assert.equal(fromHours.draft.timeEndMinutes, 12 * 60);
    assert.deepEqual(fromHours.slotKeys, ["2026-11-02T10:00", "2026-11-02T11:00"]);
    assert.equal(fromDefaults.draft.timeStart, 9);
    assert.equal(fromDefaults.draft.timeEnd, 18);
    assert.equal(fromDefaults.draft.timeStartMinutes, 9 * 60);
    assert.equal(fromDefaults.draft.timeEndMinutes, 18 * 60);
    assert.equal(fromDefaults.slotKeys[0], "2026-11-02T09:00");
    assert.equal(fromDefaults.slotKeys.at(-1), "2026-11-02T17:00");
    assert.equal(fromDefaults.slotKeys.length, 9);
  });

  it("stores 60 minutes when the chosen length is not a preset, and 30 when a 60-minute choice does not fit", () => {
    // Arrange / Act
    const preset = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-11-02",
        rangeEnd: "2026-11-02",
        timeStartMinutes: 10 * 60,
        timeEndMinutes: 12 * 60,
        slotDurationMinutes: 15,
      },
      NOW,
    );
    const clamped = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-11-02",
        rangeEnd: "2026-11-02",
        timeStartMinutes: 20 * 60,
        timeEndMinutes: 20 * 60 + 30,
        slotDurationMinutes: 60,
      },
      NOW,
    );

    // Assert
    assert.equal(preset.ok, true);
    assert.equal(clamped.ok, true);
    if (!preset.ok || !clamped.ok) return;
    assert.equal(preset.draft.slotDurationMinutes, 60);
    assert.equal(clamped.draft.slotDurationMinutes, 30);
    assert.equal(clamped.draft.timeStart, 20);
    assert.equal(clamped.draft.timeEnd, 21);
    assert.deepEqual(clamped.slotKeys, ["2026-11-02T20:00"]);
  });

  it("rejects a range with no start, an end before the start, or more than 366 days", () => {
    // Arrange
    const body = {
      title: "Sync",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range" as const,
      timeStartMinutes: 10 * 60,
      timeEndMinutes: 12 * 60,
      slotDurationMinutes: 60,
    };

    // Act / Assert
    assert.deepEqual(readEventDraft(body, NOW), { ok: false, error: "dates_required" });
    assert.deepEqual(
      readEventDraft({ ...body, rangeStart: "2026-11-10", rangeEnd: "2026-11-02" }, NOW),
      { ok: false, error: "dates_required" },
    );
    assert.deepEqual(
      readEventDraft({ ...body, rangeStart: "2026-01-01", rangeEnd: "2027-01-02" }, NOW),
      { ok: false, error: "too_many" },
    );
  });

  it("rejects an end that is not after the start", () => {
    // Arrange / Act
    const read = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-11-02",
        rangeEnd: "2026-11-02",
        timeStartMinutes: 18 * 60,
        timeEndMinutes: 9 * 60,
        slotDurationMinutes: 60,
      },
      NOW,
    );

    // Assert
    assert.deepEqual(read, { ok: false, error: "time_invalid" });
  });

  it("rejects a specific-day list that is empty, longer than 366 days, or not real days", () => {
    // Arrange
    const body = {
      title: "Sync",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "specific" as const,
      timeStartMinutes: 10 * 60,
      timeEndMinutes: 12 * 60,
      slotDurationMinutes: 60,
    };

    // Act / Assert
    assert.deepEqual(readEventDraft(body, NOW), { ok: false, error: "dates_required" });
    assert.deepEqual(readEventDraft({ ...body, specificDays: [] }, NOW), {
      ok: false,
      error: "dates_required",
    });
    assert.deepEqual(
      readEventDraft(
        { ...body, specificDays: Array.from({ length: 367 }, () => "2026-11-02") },
        NOW,
      ),
      { ok: false, error: "too_many" },
    );
    assert.deepEqual(
      readEventDraft({ ...body, specificDays: ["2026-11-02", "2026-02-31"] }, NOW),
      { ok: false, error: "dates_required" },
    );
  });

  it("saves the checked days and their slot keys", () => {
    // Arrange / Act
    const read = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "specific",
        specificDays: ["2026-11-06", "2026-11-04"],
        timeStartMinutes: 10 * 60,
        timeEndMinutes: 12 * 60,
        slotDurationMinutes: 60,
      },
      NOW,
    );

    // Assert
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.draft.specificDays, JSON.stringify(["2026-11-06", "2026-11-04"]));
    assert.equal(read.draft.rangeStart, null);
    assert.deepEqual(read.slotKeys, [
      "2026-11-04T10:00",
      "2026-11-04T11:00",
      "2026-11-06T10:00",
      "2026-11-06T11:00",
    ]);
  });

  it("rejects a half-hour grid that would exceed 2500 slots", () => {
    // Arrange — 53 days from 00:00–24:00 at 30 minutes is 2544 candidates
    const read = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-11-01",
        rangeEnd: "2026-12-23",
        timeStartMinutes: 0,
        timeEndMinutes: 24 * 60,
        slotDurationMinutes: 30,
      },
      NOW,
    );

    // Assert
    assert.deepEqual(read, { ok: false, error: "too_many" });
  });

  it("rejects an individual-clock list that is empty or longer than 2500", () => {
    // Arrange
    const body = {
      title: "Sync",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "datetimes" as const,
      slotDurationMinutes: 30,
    };
    const tooMany = manyDatetimes(2501);

    // Act / Assert
    assert.deepEqual(readEventDraft({ ...body, specificDatetimes: [] }, NOW), {
      ok: false,
      error: "dates_required",
    });
    assert.deepEqual(readEventDraft({ ...body, specificDatetimes: ["nope"] }, NOW), {
      ok: false,
      error: "dates_required",
    });
    assert.deepEqual(readEventDraft({ ...body, specificDatetimes: tooMany }, NOW), {
      ok: false,
      error: "too_many",
    });
    assert.deepEqual(
      readEventDraft({ ...body, specificDatetimes: JSON.stringify(tooMany) }, NOW),
      { ok: false, error: "too_many" },
    );
  });

  it("saves individual clocks and ignores an inverted window", () => {
    // Arrange / Act
    const read = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "datetimes",
        specificDatetimes: ["2026-11-02T14:30", "2026-11-02T09:00"],
        timeStartMinutes: 18 * 60,
        timeEndMinutes: 9 * 60,
        slotDurationMinutes: 30,
      },
      NOW,
    );

    // Assert — the window is not used, so an end before the start is not time_invalid
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.deepEqual(read.slotKeys, ["2026-11-02T09:00", "2026-11-02T14:30"]);
    assert.equal(read.draft.slotDurationMinutes, 30);
    assert.equal(read.draft.timeStartMinutes, null);
    assert.equal(read.draft.timeEndMinutes, null);
    assert.equal(read.draft.timeStart, 0);
    assert.equal(read.draft.timeEnd, 24);
    assert.equal(read.draft.specificDatetimes, JSON.stringify(["2026-11-02T09:00", "2026-11-02T14:30"]));
    assert.equal(read.draft.allowMaybe, true);
  });

  it("rejects a fixed event with no blocks, and a block whose end is not after its start", () => {
    // Arrange
    const body = {
      title: "Sync",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "fixed" as const,
    };

    // Act / Assert
    assert.deepEqual(readEventDraft({ ...body, fixedBlocks: [] }, NOW), {
      ok: false,
      error: "dates_required",
    });
    assert.deepEqual(
      readEventDraft(
        {
          ...body,
          fixedBlocks: [{ date: "2026-11-02", startMinutes: 18 * 60, endMinutes: 18 * 60 }],
        },
        NOW,
      ),
      { ok: false, error: "time_invalid" },
    );
  });

  it("saves a decided block and keeps maybe on even when the switch is off", () => {
    // Arrange / Act
    const read = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "fixed",
        fixedBlocks: [{ date: "2026-11-02", startMinutes: 18 * 60, endMinutes: 20 * 60 }],
        slotDurationMinutes: 60,
        allowMaybe: 0,
      },
      NOW,
    );

    // Assert
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.draft.allowMaybe, true);
    assert.equal(read.draft.slotDurationMinutes, 120);
    assert.equal(read.draft.timeStartMinutes, 18 * 60);
    assert.equal(read.draft.timeEndMinutes, 20 * 60);
    assert.equal(read.draft.timeStart, 18);
    assert.equal(read.draft.timeEnd, 20);
    assert.equal(read.draft.specificDatetimes, JSON.stringify(["2026-11-02T18:00/20:00"]));
    assert.deepEqual(read.slotKeys, ["2026-11-02T18:00"]);
  });

  it("rejects a day whose slots have all ended", () => {
    // Arrange / Act
    const read = readEventDraft(
      {
        title: "Sync",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-09-01",
        rangeEnd: "2026-09-01",
        timeStartMinutes: 9 * 60,
        timeEndMinutes: 10 * 60,
        slotDurationMinutes: 60,
      },
      NOW,
    );

    // Assert
    assert.deepEqual(read, { ok: false, error: "times_passed" });
  });

  it("accepts a future day when the caller does not pass a clock", () => {
    // Arrange / Act
    const read = readEventDraft({
      title: "Sync",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2099-06-01",
      rangeEnd: "2099-06-01",
      timeStartMinutes: 10 * 60,
      timeEndMinutes: 11 * 60,
      slotDurationMinutes: 60,
    });

    // Assert
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.deepEqual(read.slotKeys, ["2099-06-01T10:00"]);
  });
});

describe("isTitleOnlyEdit", () => {
  it("is true only when the body has no grid fields", () => {
    // Arrange / Act / Assert
    assert.equal(isTitleOnlyEdit({ title: "Dinner" }), true);
    assert.equal(isTitleOnlyEdit({ title: "Dinner", dateMode: "range" }), false);
    assert.equal(isTitleOnlyEdit({ title: "Dinner", fixedBlocks: [] }), false);
    assert.equal(isTitleOnlyEdit({ title: "Dinner", specificDays: [] }), false);
    assert.equal(isTitleOnlyEdit({ title: "Dinner", specificDatetimes: [] }), false);
    assert.equal(isTitleOnlyEdit({ title: "Dinner", rangeStart: "2026-11-02" }), false);
    assert.equal(isTitleOnlyEdit({ title: "Dinner", rangeEnd: "2026-11-02" }), false);
    assert.equal(isTitleOnlyEdit({ title: "Dinner", excludedDays: ["2026-01-17"] }), false);
    assert.equal(isTitleOnlyEdit({ title: "Dinner", excludedDays: null }), true);
  });
});
