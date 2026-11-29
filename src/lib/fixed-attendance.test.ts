import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createSlotFailure, generateSlotKeys, type EventSlotConfig } from "./slots";
import {
  encodeFixedBlock,
  fixedClockLabel,
  parseFixedBlocks,
  readFixedBlocks,
  serializeFixedBlocks,
} from "./fixed-attendance";

const base: EventSlotConfig = {
  organizerTimezone: "Asia/Tokyo",
  dateMode: "fixed",
  timeStart: 9,
  timeEnd: 11,
  slotDurationMinutes: 120,
  timeStartMinutes: 9 * 60,
  timeEndMinutes: 11 * 60,
};

describe("fixed attendance blocks", () => {
  it("stores 9:00–11:00 as one block and does not slice it into slots", () => {
    // Arrange
    const encoded = encodeFixedBlock("2026-11-02", 9 * 60, 11 * 60);
    const config: EventSlotConfig = {
      ...base,
      specificDatetimes: JSON.stringify([encoded]),
    };

    // Act
    const blocks = parseFixedBlocks(config.specificDatetimes);
    const keys = generateSlotKeys(config);

    // Assert
    assert.equal(encoded, "2026-11-02T09:00/11:00");
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0]?.slotKey, "2026-11-02T09:00");
    assert.equal(blocks[0]?.endMinutes, 11 * 60);
    assert.deepEqual(keys, ["2026-11-02T09:00"]);
  });

  it("rejects a backwards clock and a fourth date, and keeps a range event on its own keys", () => {
    // Arrange
    const backwards = readFixedBlocks([
      { date: "2026-11-02", startMinutes: 11 * 60, endMinutes: 9 * 60 },
    ]);
    const tooMany = readFixedBlocks([
      { date: "2026-11-02", startMinutes: 9 * 60, endMinutes: 11 * 60 },
      { date: "2026-11-03", startMinutes: 9 * 60, endMinutes: 11 * 60 },
      { date: "2026-11-04", startMinutes: 9 * 60, endMinutes: 11 * 60 },
      { date: "2026-11-05", startMinutes: 9 * 60, endMinutes: 11 * 60 },
    ]);
    const range: EventSlotConfig = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-10-28",
      rangeEnd: "2026-10-28",
      timeStart: 9,
      timeEnd: 11,
      slotDurationMinutes: 60,
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 11 * 60,
    };

    // Act
    const rangeKeys = generateSlotKeys(range);

    // Assert
    assert.equal(backwards.ok, false);
    if (!backwards.ok) assert.equal(backwards.error, "time_invalid");
    assert.equal(tooMany.ok, false);
    if (!tooMany.ok) assert.equal(tooMany.error, "dates_required");
    assert.deepEqual(rangeKeys, ["2026-10-28T09:00", "2026-10-28T10:00"]);
  });

  it("fails creation only after the decided block has ended", () => {
    // Arrange
    const config: EventSlotConfig = {
      ...base,
      specificDatetimes: serializeFixedBlocks(
        parseFixedBlocks(JSON.stringify(["2026-10-28T09:00/11:00"])),
      ),
    };

    // Act
    const stillOpen = createSlotFailure(config, new Date("2026-10-28T01:00:00.000Z"));
    const ended = createSlotFailure(config, new Date("2026-10-28T02:30:00.000Z"));

    // Assert — 11:00 JST is 02:00 UTC
    assert.equal(stillOpen, null);
    assert.equal(ended, "times_passed");
  });

  it("shows the viewer's clocks only when the zone is not the organizer's", () => {
    // Arrange
    const [block] = parseFixedBlocks(JSON.stringify(["2026-11-02T09:00/11:00"]));

    // Act
    const same = fixedClockLabel(block!, "Asia/Tokyo", "Asia/Tokyo");
    const london = fixedClockLabel(block!, "Asia/Tokyo", "Europe/London");

    // Assert
    assert.equal(same.organizerRange, "09:00–11:00");
    assert.equal(same.viewerRange, null);
    assert.equal(london.organizerRange, "09:00–11:00");
    assert.equal(london.viewerRange, "00:00–02:00");
  });

  it("accepts an end at 24:00 and rejects a date, a clock, or a duplicate that is not a block", () => {
    // Act
    const overnight = encodeFixedBlock("2026-11-02", 22 * 60, 24 * 60);
    const read = readFixedBlocks([
      "2026-11-02T09:00/11:00",
      { date: "2026-11-03", startMinutes: 13 * 60, endMinutes: 24 * 60 },
    ]);
    const duplicate = readFixedBlocks(["2026-11-02T09:00/11:00", "2026-11-02T09:00/12:00"]);
    const parsed = parseFixedBlocks(
      JSON.stringify(["2026-11-02T09:00/11:00", 1, "2026-11-02T09:00/12:00", "nope", "2026-11-02T09:15/10:15"]),
    );
    const [block] = parseFixedBlocks(JSON.stringify(["2026-11-02T09:00/11:00"]));

    // Assert
    assert.equal(overnight, "2026-11-02T22:00/24:00");
    assert.equal(encodeFixedBlock("nope", 0, 60), null);
    assert.equal(encodeFixedBlock("2026-02-31", 9 * 60, 10 * 60), null);
    assert.equal(encodeFixedBlock("2026-11-02", 15, 60), null);
    assert.equal(encodeFixedBlock("2026-11-02", 60, 60), null);
    assert.equal(read.ok, true);
    if (read.ok) {
      assert.equal(read.blocks[1]?.slotKey, "2026-11-03T13:00");
      assert.equal(
        serializeFixedBlocks(read.blocks),
        JSON.stringify(["2026-11-02T09:00/11:00", "2026-11-03T13:00/24:00"]),
      );
    }
    assert.deepEqual(duplicate, { ok: false, error: "dates_required" });
    assert.equal(parsed.length, 1);
    assert.deepEqual(parseFixedBlocks('{"a":1}'), []);
    assert.deepEqual(parseFixedBlocks("{"), []);
    assert.deepEqual(parseFixedBlocks(null), []);
    assert.deepEqual(readFixedBlocks([{ date: "2026-02-31", startMinutes: 0, endMinutes: 60 }]), {
      ok: false,
      error: "time_invalid",
    });
    assert.deepEqual(readFixedBlocks([{ date: "2026-11-02", startMinutes: 60, endMinutes: 60 }]), {
      ok: false,
      error: "time_invalid",
    });
    assert.deepEqual(readFixedBlocks([null]), { ok: false, error: "dates_required" });
    assert.deepEqual(readFixedBlocks([{ date: 20261102, startMinutes: 0, endMinutes: 60 }]), {
      ok: false,
      error: "dates_required",
    });
    assert.deepEqual(
      readFixedBlocks([{ date: "2026-11-02", startMinutes: "0", endMinutes: 60 }]),
      { ok: false, error: "dates_required" },
    );
    assert.deepEqual(readFixedBlocks(["nope"]), { ok: false, error: "dates_required" });
    assert.equal(fixedClockLabel(block!, "Asia/Tokyo", "Not/AZone").viewerRange, null);
    assert.equal(fixedClockLabel(block!, "Asia/Tokyo", "Not/AZone").organizerRange, "09:00–11:00");
  });
});
