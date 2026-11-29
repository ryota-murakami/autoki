import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  CREATE_STICKY_BAR_PX,
  datesCoveredByStickyBar,
  datetimesForSubmit,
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
});
