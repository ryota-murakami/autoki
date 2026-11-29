import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";
import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/events/[id]/slots/route";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { availabilities, events } from "@/lib/db/schema";
import { parseAvailabilitySlots } from "@/lib/availability";
import {
  planAddSlotKeys,
  planRemoveSlot,
  slotKeysForDays,
  stripSlotAnswer,
} from "@/lib/slot-edits";
import {
  computeOverlap,
  generateSlotKeys,
  type EventSlotConfig,
} from "@/lib/slots";

const legacy: EventSlotConfig = {
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range",
  rangeStart: "2026-10-28",
  rangeEnd: "2026-10-28",
  timeStart: 18,
  timeEnd: 20,
};

const modern: EventSlotConfig = {
  ...legacy,
  slotDurationMinutes: 60,
  timeStartMinutes: 18 * 60,
  timeEndMinutes: 20 * 60,
};

describe("planAddSlotKeys", () => {
  it("stores a new evening on a legacy event as YYYY-MM-DDTHH and keeps the original hours", () => {
    // Arrange
    const now = "2026-10-26T01:00:00.000Z";

    // Act
    const planned = planAddSlotKeys(legacy, ["2026-11-02T19:00"], now);
    assert.equal(planned.ok, true);
    if (!planned.ok) return;
    const keys = generateSlotKeys({
      ...legacy,
      addedSlots: JSON.stringify(planned.plan.added),
      removedSlots: JSON.stringify(planned.plan.removed),
    });

    // Assert — original hourly keys stay, and the addition matches that format
    assert.deepEqual(planned.plan.inserted, ["2026-11-02T19"]);
    assert.deepEqual(keys, ["2026-10-28T18", "2026-10-28T19", "2026-11-02T19"]);
  });

  it("rejects a half-hour start on a legacy hourly event", () => {
    // Arrange / Act
    const planned = planAddSlotKeys(legacy, ["2026-11-02T19:30"], "2026-10-26T01:00:00.000Z");

    // Assert
    assert.deepEqual(planned, { ok: false, error: "invalid_slot" });
  });

  it("keeps minute keys when the event was created with a slot length", () => {
    // Arrange
    const now = "2026-10-26T01:00:00.000Z";

    // Act
    const planned = planAddSlotKeys(modern, ["2026-11-02T19:30"], now);

    // Assert
    assert.equal(planned.ok, true);
    if (!planned.ok) return;
    assert.deepEqual(planned.plan.inserted, ["2026-11-02T19:30"]);
  });

  it("adds every slot in the original window when the organizer adds a day", () => {
    // Arrange
    const dayKeys = slotKeysForDays(modern, ["2026-11-03"]);
    assert.ok(dayKeys);

    // Act
    const planned = planAddSlotKeys(modern, dayKeys, "2026-10-26T01:00:00.000Z");

    // Assert
    assert.equal(planned.ok, true);
    if (!planned.ok) return;
    assert.deepEqual(planned.plan.inserted, ["2026-11-03T18:00", "2026-11-03T19:00"]);
  });

  it("does not refresh addedAt when the slot is already on the event", () => {
    // Arrange / Act
    const planned = planAddSlotKeys(modern, ["2026-10-28T18:00"], "2026-10-26T01:00:00.000Z");

    // Assert
    assert.deepEqual(planned, { ok: false, error: "slot_exists" });
  });
});

describe("planRemoveSlot", () => {
  it("drops only the removed slot's answer and leaves the other mark", () => {
    // Arrange
    const raw = JSON.stringify({
      "2026-10-28T18:00": "yes",
      "2026-10-28T19:00": "maybe",
    });

    // Act
    const planned = planRemoveSlot(modern, "2026-10-28T18:00", null);
    const next = stripSlotAnswer(raw, "2026-10-28T18:00");
    const untouched = stripSlotAnswer(
      JSON.stringify({ "2026-10-28T19:00": "maybe" }),
      "2026-10-28T18:00",
    );

    // Assert
    assert.equal(planned.ok, true);
    if (!planned.ok) return;
    assert.deepEqual(planned.plan.removed, ["2026-10-28T18:00"]);
    assert.deepEqual(parseAvailabilitySlots(next ?? ""), {
      "2026-10-28T19:00": "maybe",
    });
    assert.equal(untouched, null);
  });

  it("keeps a legacy yes list's other hours when one hour is removed", () => {
    // Arrange
    const raw = JSON.stringify(["2026-10-28T18", "2026-10-28T19"]);

    // Act
    const next = stripSlotAnswer(raw, "2026-10-28T18");

    // Assert
    assert.deepEqual(parseAvailabilitySlots(next ?? ""), { "2026-10-28T19": "yes" });
  });

  it("refuses to remove the confirmed slot or the last slot", () => {
    // Arrange
    const onlyOne: EventSlotConfig = {
      ...modern,
      dateMode: "datetimes",
      specificDatetimes: JSON.stringify(["2026-10-28T18:00"]),
    };

    // Act / Assert
    assert.deepEqual(planRemoveSlot(modern, "2026-10-28T18:00", "2026-10-28T18:00"), {
      ok: false,
      error: "confirmed_slot",
    });
    assert.deepEqual(planRemoveSlot(onlyOne, "2026-10-28T18:00", null), {
      ok: false,
      error: "last_slot",
    });
    assert.deepEqual(planRemoveSlot(modern, "2026-12-01T18:00", null), {
      ok: false,
      error: "not_a_candidate",
    });
  });
});

describe("computeOverlap after a slot is added", () => {
  it("leaves people who answered earlier unanswered on the new slot", () => {
    // Arrange
    const addedAt = "2026-10-26T01:00:00.000Z";
    const keys = ["2026-10-28T18:00", "2026-11-02T19:00"];

    // Act
    const overlaps = computeOverlap(
      keys,
      [
        {
          displayName: "田中",
          createdAt: "2026-10-21T00:00:00.000Z",
          answers: { "2026-10-28T18:00": "yes" },
        },
      ],
      "Asia/Tokyo",
      { "2026-11-02T19:00": addedAt },
    );

    // Assert — the original hour is still yes, the new hour is not a no
    assert.equal(overlaps[0]?.yesCount, 1);
    assert.equal(overlaps[0]?.noCount, 0);
    assert.equal(overlaps[1]?.unansweredCount, 1);
    assert.equal(overlaps[1]?.noCount, 0);
    assert.equal(overlaps[1]?.everyoneCanAttend, false);
    assert.deepEqual(overlaps[1]?.unansweredNames, ["田中"]);
  });

  it("counts a blank as no after the person submits again", () => {
    // Arrange / Act
    const overlaps = computeOverlap(
      ["2026-11-02T19:00"],
      [
        {
          displayName: "田中",
          createdAt: "2026-10-27T00:00:00.000Z",
          answers: { "2026-10-28T18:00": "yes" },
        },
      ],
      "Asia/Tokyo",
      { "2026-11-02T19:00": "2026-10-26T01:00:00.000Z" },
    );

    // Assert
    assert.equal(overlaps[0]?.noCount, 1);
    assert.equal(overlaps[0]?.unansweredCount, 0);
  });

  it("keeps an explicit unanswered mark out of the no count after they submit again", () => {
    // Arrange / Act
    const overlaps = computeOverlap(
      ["2026-11-02T19:00"],
      [
        {
          displayName: "田中",
          createdAt: "2026-10-27T00:00:00.000Z",
          answers: {
            "2026-10-28T18:00": "yes",
            "2026-11-02T19:00": "unanswered",
          },
        },
      ],
      "Asia/Tokyo",
      { "2026-11-02T19:00": "2026-10-26T01:00:00.000Z" },
    );

    // Assert — submitting again does not turn a grey cell into 不可
    assert.equal(overlaps[0]?.noCount, 0);
    assert.equal(overlaps[0]?.unansweredCount, 1);
    assert.equal(overlaps[0]?.everyoneYes, false);
    assert.deepEqual(overlaps[0]?.unansweredNames, ["田中"]);
  });
});

describe("POST /api/events/[id]/slots", () => {
  afterEach(() => {
    resetDbForTests();
  });

  async function seed() {
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    const db = await ensureDb();
    await db.insert(events).values({
      id: "evtSlots01",
      title: "[test] slots",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-10-28",
      rangeEnd: "2026-10-28",
      timeStart: 18,
      timeEnd: 20,
      slotDurationMinutes: 60,
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 20 * 60,
      organizerKey: "organizer-secret",
      confirmedSlot: "2026-10-28T19:00",
      createdAt: "2026-10-20T00:00:00.000Z",
    });
    await db.insert(availabilities).values({
      id: "ansBoth",
      eventId: "evtSlots01",
      displayName: "田中",
      slots: JSON.stringify({
        "2026-10-28T18:00": "yes",
        "2026-10-28T19:00": "maybe",
      }),
      createdAt: "2026-10-21T00:00:00.000Z",
    });
    await db.insert(availabilities).values({
      id: "ansLater",
      eventId: "evtSlots01",
      displayName: "Alex",
      slots: JSON.stringify({ "2026-10-28T19:00": "yes" }),
      createdAt: "2026-10-21T01:00:00.000Z",
    });
    return db;
  }

  function post(body: unknown) {
    return POST(
      new NextRequest("http://localhost/api/events/evtSlots01/slots", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      { params: Promise.resolve({ id: "evtSlots01" }) },
    );
  }

  it("rejects a missing key, a wrong key, and an unknown event", async () => {
    // Arrange
    await seed();

    // Act
    const missing = await post({ action: "add", slotKeys: ["2026-11-02T19:00"] });
    const wrong = await post({
      key: "someone-else",
      action: "add",
      slotKeys: ["2026-11-02T19:00"],
    });
    const missingEvent = await POST(
      new NextRequest("http://localhost/api/events/missing/slots", {
        method: "POST",
        body: JSON.stringify({
          key: "organizer-secret",
          action: "add",
          slotKeys: ["2026-11-02T19:00"],
        }),
      }),
      { params: Promise.resolve({ id: "missing" }) },
    );

    // Assert
    assert.equal(missing.status, 401);
    assert.equal(wrong.status, 403);
    assert.equal((await wrong.json()).error, "unauthorized");
    assert.equal(missingEvent.status, 404);
  });

  it("adds a slot for the organizer and keeps every existing answer", async () => {
    // Arrange
    const db = await seed();

    // Act
    const response = await post({
      key: "organizer-secret",
      action: "add",
      slotKeys: ["2026-11-02T19:00"],
    });
    const body = (await response.json()) as { slotKeys: string[] };
    const rows = await db
      .select()
      .from(availabilities)
      .where(eq(availabilities.eventId, "evtSlots01"));

    // Assert
    assert.equal(response.status, 200);
    assert.equal(body.slotKeys.includes("2026-11-02T19:00"), true);
    assert.equal(body.slotKeys.includes("2026-10-28T18:00"), true);
    assert.deepEqual(
      parseAvailabilitySlots(rows.find((row) => row.id === "ansBoth")?.slots ?? ""),
      {
        "2026-10-28T18:00": "yes",
        "2026-10-28T19:00": "maybe",
      },
    );
    assert.deepEqual(
      parseAvailabilitySlots(rows.find((row) => row.id === "ansLater")?.slots ?? ""),
      { "2026-10-28T19:00": "yes" },
    );
  });

  it("removes an unused slot's answers only and blocks removing the confirmed slot", async () => {
    // Arrange
    const db = await seed();

    // Act
    const blocked = await post({
      key: "organizer-secret",
      action: "remove",
      slotKey: "2026-10-28T19:00",
    });
    const removed = await post({
      key: "organizer-secret",
      action: "remove",
      slotKey: "2026-10-28T18:00",
    });
    const rows = await db
      .select()
      .from(availabilities)
      .where(eq(availabilities.eventId, "evtSlots01"));
    const [event] = await db
      .select()
      .from(events)
      .where(eq(events.id, "evtSlots01"));

    // Assert
    assert.equal(blocked.status, 409);
    assert.equal((await blocked.json()).error, "confirmed_slot");
    assert.equal(removed.status, 200);
    assert.equal(event?.confirmedSlot, "2026-10-28T19:00");
    assert.deepEqual(parseAvailabilitySlots(rows.find((row) => row.id === "ansBoth")?.slots ?? ""), {
      "2026-10-28T19:00": "maybe",
    });
    // Alex never marked 18:00, so that row stays a yes on the later hour.
    assert.deepEqual(parseAvailabilitySlots(rows.find((row) => row.id === "ansLater")?.slots ?? ""), {
      "2026-10-28T19:00": "yes",
    });
    assert.equal(generateSlotKeys(event!).includes("2026-10-28T18:00"), false);
    assert.equal(generateSlotKeys(event!).includes("2026-10-28T19:00"), true);
  });
});

describe("slot key checks", () => {
  it("rejects a key that is not a half-hour on a real day and expands nothing without a window", () => {
    // Arrange
    const now = "2026-10-26T01:00:00.000Z";
    const datetimes: EventSlotConfig = { ...modern, dateMode: "datetimes" };
    const fixed: EventSlotConfig = { ...modern, dateMode: "fixed" };
    const closed: EventSlotConfig = {
      ...modern,
      timeStart: 18,
      timeEnd: 18,
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 18 * 60,
    };

    // Act
    const minute = planAddSlotKeys(modern, ["2026-11-02T19"], now);

    // Assert
    assert.equal(minute.ok, true);
    if (minute.ok) assert.deepEqual(minute.plan.inserted, ["2026-11-02T19:00"]);
    assert.deepEqual(planAddSlotKeys(modern, [], now), { ok: false, error: "dates_required" });
    assert.deepEqual(planAddSlotKeys(modern, ["nope"], now), { ok: false, error: "invalid_slot" });
    assert.deepEqual(planAddSlotKeys(modern, ["2026-02-31T19:00"], now), { ok: false, error: "invalid_slot" });
    assert.deepEqual(planAddSlotKeys(modern, ["2026-11-02T24:00"], now), { ok: false, error: "invalid_slot" });
    assert.deepEqual(planAddSlotKeys(modern, ["2026-11-02T19:15"], now), { ok: false, error: "invalid_slot" });
    assert.equal(slotKeysForDays(datetimes, ["2026-11-02"]), null);
    assert.equal(slotKeysForDays(fixed, ["2026-11-02"]), null);
    assert.equal(slotKeysForDays(modern, []), null);
    assert.equal(slotKeysForDays(modern, ["2026-02-31"]), null);
    assert.equal(slotKeysForDays(closed, ["2026-11-02"]), null);
    const tooMany = Array.from({ length: 501 }, (_, index) => {
      const day = new Date(Date.UTC(2027, 0, 1 + index)).toISOString().slice(0, 10);
      return `${day}T19:00`;
    });
    assert.deepEqual(planAddSlotKeys(modern, tooMany, now), { ok: false, error: "too_many" });
  });
});
