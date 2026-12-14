import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { createClient, type Client } from "@libsql/client";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { POST as postAnalytics } from "@/app/api/analytics/route";
import { GET as getSummary } from "@/app/api/analytics/summary/route";
import { POST as createEvent } from "@/app/api/events/route";
import { GET as getEvent } from "@/app/api/events/[id]/route";
import { GET as getAvailability, POST as postAvailability } from "@/app/api/events/[id]/availability/route";
import { POST as confirmSlot } from "@/app/api/events/[id]/confirm/route";
import { GET as getEdit, PATCH as patchEdit } from "@/app/api/events/[id]/edit/route";
import { GET as getHighlights } from "@/app/api/events/[id]/highlights/route";
import { GET as getIcs } from "@/app/api/events/[id]/ics/route";
import { GET as getResults } from "@/app/api/events/[id]/results/route";
import { POST as postSlots } from "@/app/api/events/[id]/slots/route";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { availabilities, events } from "@/lib/db/schema";
import { serializeFixedBlocks } from "@/lib/fixed-attendance";
import { RATE_WINDOW_MS, takeRateLimit } from "@/lib/rate-limit";

const eventId = "evtEdges01";
const fixedId = "evtEdges02";
const key = "organizer-secret";

/**
 * Instant before the December grids these cases save.
 *
 * `readEventDraft` uses `new Date()` and returns `times_passed` once every
 * slot has ended. The cases below name `2026-12-14`. This instant keeps that
 * day open whether the suite runs on that day or years later.
 */
const OPEN_GRID = new Date("2026-12-01T00:00:00.000Z");

/**
 * Hold `Date` on {@link OPEN_GRID}.
 *
 * The edit case and the create-race cases call this before a PATCH or POST
 * that stores `2026-12-14`. `vi.useRealTimers()` in `afterEach` puts the
 * clock back so later cases see the machine time. Only `Date` is faked, so
 * timers the routes already use keep running.
 *
 * @example
 * ```ts
 * freezeBeforeDecemberGrid();
 * ```
 */
function freezeBeforeDecemberGrid(): void {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(OPEN_GRID);
}

describe("event and analytics routes that reject a bad request", () => {
  afterEach(() => {
    vi.useRealTimers();
    resetDbForTests();
  });

  async function seed() {
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    const db = await ensureDb();
    await db.insert(events).values([
      {
        id: eventId,
        title: "定例",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-10-28",
        rangeEnd: "2026-10-28",
        specificDays: '["2026-10-28"]',
        timeStart: 18,
        timeEnd: 20,
        slotDurationMinutes: 60,
        timeStartMinutes: 18 * 60,
        timeEndMinutes: 20 * 60,
        organizerKey: key,
        confirmedSlot: null,
        createdAt: "2026-10-20T00:00:00.000Z",
      },
      {
        id: fixedId,
        title: "出席確認",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "fixed",
        timeStart: 9,
        timeEnd: 11,
        specificDatetimes: serializeFixedBlocks([
          {
            date: "2026-11-02",
            startMinutes: 9 * 60,
            endMinutes: 11 * 60,
            slotKey: "2026-11-02T09:00",
          },
        ]),
        organizerKey: key,
        confirmedSlot: null,
        createdAt: "2026-10-20T00:00:00.000Z",
      },
    ]);
    return db;
  }

  function call(
    handler: (request: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<Response>,
    url: string,
    id: string,
    init?: ConstructorParameters<typeof NextRequest>[1],
  ) {
    return handler(new NextRequest(url, init), { params: Promise.resolve({ id }) });
  }

  it("refuses to load an edit form without a matching organizer key", async () => {
    // Arrange
    await seed();

    // Act
    const badId = await call(getEdit, "http://localhost/api/events/!!/edit", "!!");
    const noKey = await call(getEdit, `http://localhost/api/events/${eventId}/edit`, eventId);
    const missing = await call(getEdit, "http://localhost/api/events/missingid/edit?key=x", "missingid");
    const wrong = await call(getEdit, `http://localhost/api/events/${eventId}/edit?key=nope`, eventId);
    const ok = await call(getEdit, `http://localhost/api/events/${eventId}/edit?key=${key}`, eventId);

    // Assert
    assert.equal(badId.status, 404);
    assert.equal(noKey.status, 401);
    assert.equal(missing.status, 404);
    assert.equal(wrong.status, 403);
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).title, "定例");
  });

  it("rejects a title-only edit that is blank or longer than 200 characters", async () => {
    // Arrange
    await seed();
    const patch = (body: unknown, id = eventId) =>
      call(patchEdit, `http://localhost/api/events/${id}/edit`, id, {
        method: "PATCH",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
      });

    // Act
    const badId = await patch({ key, title: "定例" }, "!!");
    const broken = await call(patchEdit, `http://localhost/api/events/${eventId}/edit`, eventId, {
      method: "PATCH",
      body: "{",
      headers: { "content-type": "application/json" },
    });
    const noKey = await patch({ title: "定例" });
    const blank = await patch({ key, title: " \n " });
    const long = await patch({ key, title: "あ".repeat(201) });
    const renamed = await patch({ key, title: "  新年会  ", allowMaybe: false });

    // Assert
    assert.equal(badId.status, 404);
    assert.equal(broken.status, 400);
    assert.equal(noKey.status, 401);
    assert.equal(blank.status, 400);
    assert.equal((await blank.json()).error, "title_required");
    assert.equal(long.status, 400);
    assert.equal((await long.json()).error, "title_too_long");
    const renamedBody = await renamed.json();
    assert.equal(renamed.status, 200);
    assert.equal(renamedBody.title, "新年会");
    assert.equal(renamedBody.allowMaybe, false);
  });

  it("returns recommended times without the organizer key, and 404s a bad id", async () => {
    // Arrange
    await seed();

    // Act
    const badId = await call(getHighlights, "http://localhost/api/events/!!/highlights", "!!");
    const missing = await call(getHighlights, "http://localhost/api/events/missingid/highlights", "missingid");
    const ok = await call(getHighlights, `http://localhost/api/events/${eventId}/highlights`, eventId);

    // Assert
    assert.equal(badId.status, 404);
    assert.equal(missing.status, 404);
    const body = await ok.json();
    assert.equal(ok.status, 200);
    assert.equal(body.title, "定例");
    assert.ok(Array.isArray(body.bestSlots));
    assert.ok(Array.isArray(body.untouchedSlotKeys));
  });

  it("counts answers and reloads one saved answer", async () => {
    // Arrange
    const db = await seed();
    await db.insert(availabilities).values({
      id: "ansEdges001",
      eventId,
      displayName: "田中",
      slots: JSON.stringify({ "2026-10-28T18:00": "yes" }),
      createdAt: "2026-10-21T00:00:00.000Z",
    });
    const post = (body: unknown, id = eventId) =>
      call(postAvailability, `http://localhost/api/events/${id}/availability`, id, {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
      });

    // Act
    const badId = await call(getAvailability, "http://localhost/api/events/!!/availability", "!!");
    const badAnswer = await call(
      getAvailability,
      `http://localhost/api/events/${eventId}/availability?answerId=!!`,
      eventId,
    );
    const missingAnswer = await call(
      getAvailability,
      `http://localhost/api/events/${eventId}/availability?answerId=missingid`,
      eventId,
    );
    const count = await call(getAvailability, `http://localhost/api/events/${eventId}/availability`, eventId);
    const loaded = await call(
      getAvailability,
      `http://localhost/api/events/${eventId}/availability?answerId=ansEdges001`,
      eventId,
    );
    const empty = await post({ displayName: "佐藤", answers: {} });
    const updated = await post({
      id: "ansEdges001",
      displayName: "田中",
      answers: { "2026-10-28T18:00": "yes", "2026-10-28T19:00": "no" },
    });
    const stale = await post({
      id: "notstored1",
      displayName: "鈴木",
      answers: { "2026-10-28T18:00": "yes" },
    });
    const absent = await post({ displayName: "佐藤", answers: { "2026-10-28T18:00": "yes" } }, "missingid");

    // Assert
    assert.equal(badId.status, 404);
    assert.equal(badAnswer.status, 404);
    assert.equal(missingAnswer.status, 404);
    assert.equal((await count.json()).count, 1);
    assert.equal((await loaded.json()).displayName, "田中");
    assert.equal(empty.status, 400);
    assert.equal((await empty.json()).error, "slots_required");
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).id, "ansEdges001");
    assert.equal(stale.status, 200);
    assert.notEqual((await stale.json()).id, "notstored1");
    assert.equal(absent.status, 404);
  });

  it("refuses slot edits that are not a real add or remove", async () => {
    // Arrange
    await seed();
    const post = (body: unknown, id = eventId) =>
      call(postSlots, `http://localhost/api/events/${id}/slots`, id, {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
      });

    // Act
    const badId = await post({ key, action: "add", slotKeys: [] }, "!!");
    const fixed = await post({ key, action: "add", slotKeys: ["2026-11-02T09:00"] }, fixedId);
    const notArray = await post({ key, action: "add", slotKeys: "2026-11-02T09:00" });
    const badDay = await post({ key, action: "addDays", days: ["not-a-day"] });
    const blankRemove = await post({ key, action: "remove", slotKey: "" });
    const unknown = await post({ key, action: "rename" });

    // Assert
    assert.equal(badId.status, 404);
    assert.equal(fixed.status, 400);
    assert.equal(notArray.status, 400);
    assert.equal(badDay.status, 400);
    assert.equal(blankRemove.status, 400);
    assert.equal(unknown.status, 400);
  });

  it("rejects a calendar file whose start or end is not the candidate", async () => {
    // Arrange
    await seed();

    // Act
    const badId = await call(getIcs, "http://localhost/api/events/!!/ics?start=2026-10-28T09:00:00.000Z", "!!");
    const noStart = await call(getIcs, `http://localhost/api/events/${eventId}/ics`, eventId);
    const missing = await call(getIcs, "http://localhost/api/events/missingid/ics?start=2026-10-28T09:00:00.000Z", "missingid");
    const badSlot = await call(
      getIcs,
      `http://localhost/api/events/${eventId}/ics?start=nope`,
      eventId,
    );
    const mismatch = await call(
      getIcs,
      `http://localhost/api/events/${eventId}/ics?start=2026-10-28T18:00&end=2026-10-28T00:00:00.000Z&locale=ko`,
      eventId,
    );

    // Assert
    assert.equal(badId.status, 404);
    assert.equal(noStart.status, 400);
    assert.equal(missing.status, 404);
    assert.equal(badSlot.status, 400);
    assert.equal((await badSlot.json()).error, "invalid_slot");
    assert.equal(mismatch.status, 400);
    assert.equal((await mismatch.json()).error, "time_mismatch");
  });

  it("keeps results private and omits the hour window on a decided time", async () => {
    // Arrange
    await seed();

    // Act
    const badId = await call(getResults, "http://localhost/api/events/!!/results?key=x", "!!");
    const noKey = await call(getResults, `http://localhost/api/events/${eventId}/results`, eventId);
    const missing = await call(getResults, "http://localhost/api/events/missingid/results?key=x", "missingid");
    const wrong = await call(getResults, `http://localhost/api/events/${eventId}/results?key=nope`, eventId);
    const fixed = await call(getResults, `http://localhost/api/events/${fixedId}/results?key=${key}`, fixedId);

    // Assert
    assert.equal(badId.status, 404);
    assert.equal(noKey.status, 401);
    assert.equal(missing.status, 404);
    assert.equal(wrong.status, 403);
    const body = await fixed.json();
    assert.equal(fixed.status, 200);
    assert.equal(body.event.windowStart, null);
    assert.equal(body.event.fixedBlocks.length, 1);
    assert.equal(body.event.fixedBlocks[0].date, "2026-11-02");
  });

  it("returns public slot keys, including a fixed block, and 500s on a corrupt day list", async () => {
    // Arrange
    const db = await seed();

    // Act
    const missing = await call(getEvent, "http://localhost/api/events/missingid", "missingid");
    const fixed = await call(getEvent, `http://localhost/api/events/${fixedId}`, fixedId);
    await db.update(events).set({ specificDays: "{" }).where(eq(events.id, eventId));
    const corrupt = await call(getEvent, `http://localhost/api/events/${eventId}`, eventId);

    // Assert
    assert.equal(missing.status, 404);
    const fixedBody = await fixed.json();
    assert.equal(fixed.status, 200);
    assert.equal(fixedBody.fixedBlocks[0].startMinutes, 9 * 60);
    assert.equal(corrupt.status, 500);
  });

  it("rejects a confirm that has no event or no key", async () => {
    // Arrange
    await seed();
    const post = (body: unknown, id = eventId) =>
      call(confirmSlot, `http://localhost/api/events/${id}/confirm`, id, {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
        headers: { "content-type": "application/json" },
      });

    // Act
    const badId = await post({ key, slotKey: null }, "!!");
    const broken = await post("{");
    const noKey = await post({ slotKey: null });
    const missing = await post({ key, slotKey: null }, "missingid");

    // Assert
    assert.equal(badId.status, 404);
    assert.equal(broken.status, 400);
    assert.equal(noKey.status, 401);
    assert.equal(missing.status, 404);
  });


  it("saves a title, replaces the grid, and keeps the grid when only the title moves", async () => {
    // Arrange — 2026-12-14 must still be open, including the day-only edit at the end
    freezeBeforeDecemberGrid();
    const db = await seed();
    const patch = (body: unknown, id = eventId) =>
      call(patchEdit, `http://localhost/api/events/${id}/edit`, id, {
        method: "PATCH",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.40" },
      });
    const nextGrid = {
      key,
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range" as const,
      rangeStart: "2026-12-14",
      rangeEnd: "2026-12-15",
      timeStartMinutes: 10 * 60,
      timeEndMinutes: 12 * 60,
      slotDurationMinutes: 60,
      allowMaybe: true,
    };

    // Act
    const missingTitle = await patch({ key });
    const renamed = await patch({ key, title: "  新年会  " });
    const maybeOn = await patch({ key, title: "新年会", allowMaybe: true });
    const fixed = await patch({ key, title: "出席", allowMaybe: false }, fixedId);
    const missing = await patch({ key, title: "ない" }, "missingid");
    const badZone = await patch({
      ...nextGrid,
      title: "届かない",
      organizerTimezone: "Not/AZone",
    });
    const structural = await patch({ ...nextGrid, title: "冬の定例" });
    const sameTrue = await patch({ ...nextGrid, title: "冬の定例・確認" });
    const structuralOff = await patch({
      ...nextGrid,
      title: "冬の定例",
      rangeEnd: "2026-12-16",
      allowMaybe: false,
    });
    const sameGrid = await patch({
      ...nextGrid,
      title: "冬の定例・名前だけ",
      rangeEnd: "2026-12-16",
      allowMaybe: false,
    });
    await db.insert(availabilities).values({
      id: "ansEdges009",
      eventId,
      displayName: "田中",
      slots: JSON.stringify({ "2026-12-14T10:00": "yes" }),
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    const shifted = await patch({
      ...nextGrid,
      title: "1時間ずらす",
      timeStartMinutes: 11 * 60,
      timeEndMinutes: 13 * 60,
      rangeEnd: "2026-12-15",
    });
    const wrongKey = await patch({ ...nextGrid, key: "nope", title: "だめ" });
    const withAnswers = await call(
      getEdit,
      `http://localhost/api/events/${eventId}/edit?key=${key}`,
      eventId,
    );

    // Assert
    assert.equal(missingTitle.status, 400);
    assert.equal((await missingTitle.json()).error, "title_required");
    assert.equal((await renamed.json()).allowMaybe, true);
    assert.equal((await maybeOn.json()).allowMaybe, true);
    assert.equal(fixed.status, 200);
    assert.equal((await fixed.json()).allowMaybe, true);
    assert.equal(missing.status, 404);
    assert.equal(badZone.status, 400);
    assert.equal((await badZone.json()).error, "timezone_invalid");
    const structuralBody = await structural.json();
    assert.equal(structural.status, 200, JSON.stringify(structuralBody));
    assert.equal(structuralBody.structural, true);
    const sameTrueBody = await sameTrue.json();
    assert.equal(sameTrue.status, 200, JSON.stringify(sameTrueBody));
    assert.equal(sameTrueBody.structural, false);
    assert.equal(sameTrueBody.allowMaybe, true);
    const offBody = await structuralOff.json();
    assert.equal(structuralOff.status, 200, JSON.stringify(offBody));
    assert.equal(offBody.structural, true);
    assert.equal(offBody.allowMaybe, false);
    const sameBody = await sameGrid.json();
    assert.equal(sameGrid.status, 200, JSON.stringify(sameBody));
    assert.equal(sameBody.structural, false);
    assert.equal(sameBody.title, "冬の定例・名前だけ");
    const shiftedBody = await shifted.json();
    assert.equal(shifted.status, 200, JSON.stringify(shiftedBody));
    assert.equal(shiftedBody.structural, true);
    assert.equal(wrongKey.status, 403);
    const [kept] = await db
      .select()
      .from(availabilities)
      .where(eq(availabilities.eventId, eventId));
    assert.equal(kept?.slots, JSON.stringify({ "2026-12-14T10:00": "yes" }));
    const [savedEvent] = await db.select().from(events).where(eq(events.id, eventId));
    assert.equal(savedEvent?.timeStartMinutes, 11 * 60);
    assert.equal(savedEvent?.timeEndMinutes, 13 * 60);
    assert.equal(savedEvent?.rangeEnd, "2026-12-15");
    assert.match(savedEvent?.addedSlots ?? "", /2026-12-14T12:00/);
    const answeredView = await withAnswers.json();
    assert.equal(withAnswers.status, 200);
    assert.deepEqual(answeredView.answerMarks, [["2026-12-14T10:00"]]);

    // Act — datetime mode stores no daily window, so the minute columns are null
    const clocks = await patch({
      key,
      title: "日時だけ",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "datetimes",
      specificDatetimes: ["2026-12-20T16:30"],
      slotDurationMinutes: 60,
    });

    // Assert
    assert.equal(clocks.status, 200);
    const [clockEvent] = await db.select().from(events).where(eq(events.id, eventId));
    assert.equal(clockEvent?.rangeStart, null);
    assert.equal(clockEvent?.rangeEnd, null);
    assert.equal(clockEvent?.timeStartMinutes, null);
    assert.equal(clockEvent?.timeEndMinutes, null);

    // Arrange — a pre-migration row whose new days are a subset, so nothing is added
    await db
      .update(events)
      .set({
        dateMode: "range",
        rangeStart: "2026-12-14",
        rangeEnd: "2026-12-15",
        specificDays: null,
        specificDatetimes: null,
        timeStart: 11,
        timeEnd: 13,
        slotDurationMinutes: null,
        timeStartMinutes: null,
        timeEndMinutes: null,
        addedSlots: null,
        removedSlots: null,
      })
      .where(eq(events.id, eventId));
    const narrowed = await patch({
      key,
      title: "日付だけ",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "specific",
      specificDays: ["2026-12-14"],
      timeStartMinutes: 11 * 60,
      timeEndMinutes: 13 * 60,
      slotDurationMinutes: 60,
    });

    // Assert — the hour spelling stays, and a shorter day list adds no slots
    assert.equal(narrowed.status, 200);
    assert.equal((await narrowed.json()).structural, true);
    const [legacySaved] = await db.select().from(events).where(eq(events.id, eventId));
    assert.equal(legacySaved?.rangeStart, null);
    assert.equal(legacySaved?.rangeEnd, null);
    assert.equal(legacySaved?.slotDurationMinutes, null);
    assert.equal(legacySaved?.timeStartMinutes, null);
    assert.equal(legacySaved?.timeEndMinutes, null);
    assert.equal(legacySaved?.timeStart, 11);
    assert.equal(legacySaved?.addedSlots, null);
    assert.equal(kept?.slots, JSON.stringify({ "2026-12-14T10:00": "yes" }));
  });

  it("returns 500 when a route cannot read the database", async () => {
    // Arrange
    const inner = createClient({ url: ":memory:" });
    const failing = new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "execute") {
          return async () => {
            throw new Error("disk I/O error");
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;
    setDbClientForTests(failing);
    const errors: unknown[] = [];
    const spy = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args[0]);
    };
    const json = (path: string, body: unknown) =>
      call(
        postAvailability,
        `http://localhost${path}`,
        eventId,
        {
          method: "POST",
          body: JSON.stringify(body),
          headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.41" },
        },
      );

    try {
      // Act
      const edit = await call(getEdit, `http://localhost/api/events/${eventId}/edit?key=${key}`, eventId);
      const patch = await call(patchEdit, `http://localhost/api/events/${eventId}/edit`, eventId, {
        method: "PATCH",
        body: JSON.stringify({ key, title: "定例" }),
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.41" },
      });
      const answer = await json(`/api/events/${eventId}/availability`, {
        displayName: "田中",
        answers: { "2026-10-28T18:00": "yes" },
      });
      const loaded = await call(
        getAvailability,
        `http://localhost/api/events/${eventId}/availability`,
        eventId,
      );
      const slots = await call(postSlots, `http://localhost/api/events/${eventId}/slots`, eventId, {
        method: "POST",
        body: JSON.stringify({ key, action: "add", slotKeys: ["2026-12-20T10:00"] }),
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.41" },
      });
      const ics = await call(
        getIcs,
        `http://localhost/api/events/${eventId}/ics?start=2026-10-28T18:00`,
        eventId,
      );
      const confirm = await call(confirmSlot, `http://localhost/api/events/${eventId}/confirm`, eventId, {
        method: "POST",
        body: JSON.stringify({ key, slotKey: "2026-10-28T18:00" }),
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.41" },
      });
      const results = await call(
        getResults,
        `http://localhost/api/events/${eventId}/results?key=${key}`,
        eventId,
      );

      // Assert
      assert.equal(edit.status, 500);
      assert.equal(patch.status, 500);
      assert.equal(answer.status, 500);
      assert.equal(loaded.status, 500);
      assert.equal(slots.status, 500);
      assert.equal(ics.status, 500);
      assert.equal(confirm.status, 500);
      assert.equal(results.status, 500);
      assert.ok(errors.length >= 8);
    } finally {
      console.error = spy;
    }
  });

  it("rejects a write that has already used its minute, and still adds a future day", async () => {
    // Arrange
    const db = await seed();
    const open = await call(postSlots, `http://localhost/api/events/${eventId}/slots`, eventId, {
      method: "POST",
      body: JSON.stringify({ key, action: "addDays", days: ["2026-12-21"] }),
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.46" },
    });
    const removedOpen = await call(postSlots, `http://localhost/api/events/${eventId}/slots`, eventId, {
      method: "POST",
      body: JSON.stringify({ key, action: "remove", slotKey: "2026-10-28T18:00" }),
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.46" },
    });
    await db.update(events).set({ confirmedSlot: "2026-10-28T18:00" }).where(eq(events.id, eventId));
    let decision = takeRateLimit("answer:203.0.113.42", 120, RATE_WINDOW_MS);
    while (decision.ok) decision = takeRateLimit("answer:203.0.113.42", 120, RATE_WINDOW_MS);
    let editDecision = takeRateLimit("edit:203.0.113.43", 60, RATE_WINDOW_MS);
    while (editDecision.ok) editDecision = takeRateLimit("edit:203.0.113.43", 60, RATE_WINDOW_MS);

    // Act
    const limited = await call(postAvailability, `http://localhost/api/events/${eventId}/availability`, eventId, {
      method: "POST",
      body: JSON.stringify({ displayName: "田中", answers: { "2026-10-28T18:00": "yes" } }),
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.42" },
    });
    const badId = await call(postAvailability, "http://localhost/api/events/!!/availability", "!!", {
      method: "POST",
      body: JSON.stringify({ displayName: "田中", answers: {} }),
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.44" },
    });
    const limitedSlots = await call(postSlots, `http://localhost/api/events/${eventId}/slots`, eventId, {
      method: "POST",
      body: JSON.stringify({ key, action: "addDays", days: ["2026-12-20"] }),
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.43" },
    });
    const badDays = await call(postSlots, `http://localhost/api/events/${eventId}/slots`, eventId, {
      method: "POST",
      body: JSON.stringify({ key, action: "addDays", days: [1] }),
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.45" },
    });
    const added = await call(postSlots, `http://localhost/api/events/${eventId}/slots`, eventId, {
      method: "POST",
      body: JSON.stringify({ key, action: "addDays", days: ["2026-12-20"] }),
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.45" },
    });
    const removed = await call(postSlots, `http://localhost/api/events/${eventId}/slots`, eventId, {
      method: "POST",
      body: JSON.stringify({ key, action: "remove", slotKey: "2026-12-20T18:00" }),
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.45" },
    });

    // Assert
    const openBody = await open.json();
    assert.equal(open.status, 200, JSON.stringify(openBody));
    assert.equal(openBody.confirmedSlot, null);
    const removedOpenBody = await removedOpen.json();
    assert.equal(removedOpen.status, 200, JSON.stringify(removedOpenBody));
    assert.equal(removedOpenBody.confirmedSlot, null);
    assert.equal(limited.status, 429);
    assert.equal(badId.status, 404);
    assert.equal(limitedSlots.status, 429);
    assert.equal(badDays.status, 400);
    const addedBody = await added.json();
    assert.equal(added.status, 200, JSON.stringify(addedBody));
    assert.equal(addedBody.confirmedSlot, "2026-10-28T18:00");
    assert.equal(removed.status, 200);
  });

  it("downloads a calendar file and rejects a zone the clock cannot place", async () => {
    // Arrange
    const db = await seed();

    // Act
    const file = await call(
      getIcs,
      `http://localhost/api/events/${eventId}/ics?start=2026-10-28T18:00&locale=en`,
      eventId,
    );
    await db.update(events).set({ organizerTimezone: "Not/AZone" }).where(eq(events.id, eventId));
    const badZone = await call(
      getIcs,
      `http://localhost/api/events/${eventId}/ics?start=2026-10-28T18:00`,
      eventId,
    );

    // Assert
    assert.equal(file.status, 200);
    assert.match(file.headers.get("content-type") ?? "", /text\/calendar/);
    assert.match(await file.text(), /BEGIN:VCALENDAR/);
    assert.equal(badZone.status, 400);
    assert.equal((await badZone.json()).error, "invalid_slot");
  });

  it("404s an answer whose event row is already gone", async () => {
    // Arrange
    const db = await seed();
    await db.insert(availabilities).values({
      id: "ansOrphan01",
      eventId,
      displayName: "田中",
      slots: JSON.stringify({ "2026-10-28T18:00": "yes" }),
      createdAt: "2026-10-21T00:00:00.000Z",
    });
    await db.$client.execute("PRAGMA foreign_keys = OFF");
    await db.delete(events).where(eq(events.id, eventId));

    // Act
    const response = await call(
      getAvailability,
      `http://localhost/api/events/${eventId}/availability?answerId=ansOrphan01`,
      eventId,
    );

    // Assert
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error, "not_found");
  });
});

describe("a raced create returns the row the unique index kept", () => {
  beforeEach(() => {
    // The shared draft is only 2026-12-14. A real clock on or after that day is times_passed.
    freezeBeforeDecemberGrid();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetDbForTests();
  });

  const draft = {
    title: "定例",
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart: "2026-12-14",
    rangeEnd: "2026-12-14",
    timeStartMinutes: 9 * 60,
    timeEndMinutes: 18 * 60,
    slotDurationMinutes: 60,
  };
  const idempotencyKey = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

  function post(body: unknown) {
    return createEvent(
      new NextRequest("http://localhost/api/events", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
      }),
    );
  }

  function throwingInserts(inner: Client, beforeThrow?: () => Promise<void>) {
    return new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "execute") {
          return async (statement: Parameters<Client["execute"]>[0]) => {
            const sql = typeof statement === "string" ? statement : (statement as { sql: string }).sql;
            if (/insert into/i.test(sql) && /events/i.test(sql)) {
              if (beforeThrow) await beforeThrow();
              throw new Error("SQLITE_CONSTRAINT: UNIQUE constraint failed: events.idempotency_key");
            }
            return target.execute(statement);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;
  }

  it("replays the event when the insert loses the unique-key race", async () => {
    // Arrange — the winner's row appears as the loser's insert is rejected
    const inner = createClient({ url: ":memory:" });
    setDbClientForTests(inner);
    const db = await ensureDb();
    const wrapped = throwingInserts(inner, async () => {
      await db.insert(events).values({
        id: "evtRace0001",
        title: "定例",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-12-14",
        rangeEnd: "2026-12-14",
        timeStart: 9,
        timeEnd: 18,
        slotDurationMinutes: 60,
        timeStartMinutes: 9 * 60,
        timeEndMinutes: 18 * 60,
        organizerKey: "winner-secret",
        idempotencyKey,
        createdAt: new Date().toISOString(),
        allowMaybe: 1,
      });
    });
    setDbClientForTests(wrapped);

    // Act
    const response = await post({ ...draft, idempotencyKey });

    // Assert
    const replay = await response.json();
    assert.equal(response.status, 200);
    assert.equal(replay.id, "evtRace0001");
    assert.equal(replay.organizerKey, "winner-secret");
  });

  it("returns 500 when the conflicting row is already outside the replay window", async () => {
    // Arrange
    const inner = createClient({ url: ":memory:" });
    setDbClientForTests(inner);
    const db = await ensureDb();
    const wrapped = throwingInserts(inner, async () => {
      await db.insert(events).values({
        id: "evtRace0002",
        title: "定例",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-12-14",
        rangeEnd: "2026-12-14",
        timeStart: 9,
        timeEnd: 18,
        organizerKey: "old-secret",
        idempotencyKey,
        createdAt: "2020-01-01T00:00:00.000Z",
        allowMaybe: 1,
      });
    });
    setDbClientForTests(wrapped);

    // Act
    const stale = await post({ ...draft, idempotencyKey });

    // Assert
    assert.equal(stale.status, 500);
  });

  it("returns 500 when the unique index rejects an insert and no row can be replayed", async () => {
    // Arrange
    const inner = createClient({ url: ":memory:" });
    setDbClientForTests(inner);
    await ensureDb();
    setDbClientForTests(throwingInserts(inner));

    // Act
    const missing = await post({ ...draft, idempotencyKey: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" });
    const unkeyed = await post(draft);

    // Assert
    assert.equal(missing.status, 500);
    assert.equal(unkeyed.status, 500);
  });

  it("rejects an idempotency key that is not a UUID", async () => {
    // Arrange
    const inner = createClient({ url: ":memory:" });
    setDbClientForTests(inner);
    await ensureDb();

    // Act
    const response = await post({ ...draft, idempotencyKey: 12 });

    // Assert
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, "invalid_idempotency_key");
  });

});

describe("analytics ingest and summary", () => {
  afterEach(() => {
    resetDbForTests();
    delete process.env.ANALYTICS_API_KEY;
  });

  it("rejects an unknown analytics type and a summary without the production key", async () => {
    // Arrange
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();
    const previous = process.env.NODE_ENV;
    (process.env as { NODE_ENV?: string }).NODE_ENV = "production";
    process.env.ANALYTICS_API_KEY = "secret-key";

    try {
      // Act
      const badType = await postAnalytics(
        new NextRequest("http://localhost/api/analytics", {
          method: "POST",
          body: JSON.stringify({ type: "not-a-type" }),
          headers: { "content-type": "application/json" },
        }),
      );
      const locked = await getSummary(new NextRequest("http://localhost/api/analytics/summary"));
      const opened = await getSummary(
        new NextRequest("http://localhost/api/analytics/summary", {
          headers: { authorization: "Bearer secret-key" },
        }),
      );

      // Assert
      assert.equal(badType.status, 400);
      assert.equal((await badType.json()).error, "invalid_type");
      assert.equal(locked.status, 401);
      assert.equal(opened.status, 200);
      assert.equal((await opened.json()).range.tz, "UTC");
    } finally {
      (process.env as { NODE_ENV?: string }).NODE_ENV = previous;
    }
  });

  it("returns 500 when the database throws while reading or writing analytics", async () => {
    // Arrange
    const inner = createClient({ url: ":memory:" });
    const wrapped = new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "execute" || prop === "executeMultiple") {
          return async () => {
            throw new Error("disk I/O error");
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;
    setDbClientForTests(wrapped);

    // Act
    const ingested = await postAnalytics(
      new NextRequest("http://localhost/api/analytics", {
        method: "POST",
        body: JSON.stringify({ type: "page_view", metadata: { path: "/" } }),
        headers: { "content-type": "application/json" },
      }),
    );
    const summary = await getSummary(new NextRequest("http://localhost/api/analytics/summary"));
    const highlights = await getHighlights(
      new NextRequest(`http://localhost/api/events/${eventId}/highlights`),
      { params: Promise.resolve({ id: eventId }) },
    );

    // Assert
    assert.equal(ingested.status, 500);
    assert.equal(summary.status, 500);
    assert.equal(highlights.status, 500);
  });

  it("stores a string ref and the internal cookie, and stops after the minute is full", async () => {
    // Arrange
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();
    let decision = takeRateLimit("analytics:203.0.113.60", 180, RATE_WINDOW_MS);
    while (decision.ok) decision = takeRateLimit("analytics:203.0.113.60", 180, RATE_WINDOW_MS);

    // Act
    const stored = await postAnalytics(
      new NextRequest("http://localhost/api/analytics", {
        method: "POST",
        body: JSON.stringify({
          type: "page_view",
          metadata: { path: "/", ref: "producthunt" },
        }),
        headers: {
          "content-type": "application/json",
          cookie: "autoki_internal=1",
          "x-forwarded-for": "203.0.113.61",
        },
      }),
    );
    const limited = await postAnalytics(
      new NextRequest("http://localhost/api/analytics", {
        method: "POST",
        body: JSON.stringify({ type: "page_view" }),
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.60" },
      }),
    );

    // Assert
    assert.equal(stored.status, 200);
    assert.equal(limited.status, 429);
  });
});

describe("the process-wide create cap", () => {
  afterEach(() => {
    resetDbForTests();
  });

  it("answers 429 when this process has already accepted 60 creates", async () => {
    // Arrange — last, so earlier creates in this file still fit in the window
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();
    let blocked = takeRateLimit("create:global", 60, RATE_WINDOW_MS);
    while (blocked.ok) blocked = takeRateLimit("create:global", 60, RATE_WINDOW_MS);

    // Act
    const limited = await createEvent(
      new NextRequest("http://localhost/api/events", {
        method: "POST",
        body: JSON.stringify({ title: "定例" }),
        headers: { "content-type": "application/json" },
      }),
    );

    // Assert
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).error, "rate_limited");
    assert.equal(limited.headers.get("retry-after"), String(blocked.retryAfterSeconds));
  });
});
