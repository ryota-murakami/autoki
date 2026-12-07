import { expect, test } from "./fixtures/coverage";
import { BASELINE_EVENT_ID } from "./fixtures/baseline";

const FUTURE = {
  title: "[test] API edges",
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range" as const,
  rangeStart: "2026-12-20",
  rangeEnd: "2026-12-21",
  timeStartMinutes: 10 * 60,
  timeEndMinutes: 12 * 60,
  slotDurationMinutes: 60,
};

/**
 * POST JSON as one client address.
 *
 * @param body - JSON body.
 * @param ip - First `x-forwarded-for` hop.
 * @returns Playwright request options.
 */
function post(body: unknown, ip: string) {
  return {
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    data: body,
  };
}

test("slot edits reject a bad key, a fixed event, and the last candidate", async ({ request }) => {
  // Arrange
  const created = await request.post(
    "/api/events?internal=1",
    post({ ...FUTURE, title: "[test] API slots" }, "203.0.113.40"),
  );
  expect(created.status()).toBe(200);
  const event = (await created.json()) as { id: string; organizerKey: string };
  const loaded = await request.get(`/api/events/${event.id}?internal=1`);
  const { slotKeys } = (await loaded.json()) as { slotKeys: string[] };
  expect(slotKeys.length).toBeGreaterThan(1);

  // Act
  const missingKey = await request.post(
    `/api/events/${event.id}/slots?internal=1`,
    post({ action: "add", slotKeys: ["2026-12-22T10:00"] }, "203.0.113.41"),
  );
  const wrongKey = await request.post(
    `/api/events/${event.id}/slots?internal=1`,
    post({ key: "not-the-key", action: "add", slotKeys: ["2026-12-22T10:00"] }, "203.0.113.41"),
  );
  const badAction = await request.post(
    `/api/events/${event.id}/slots?internal=1`,
    post({ key: event.organizerKey, action: "nope" }, "203.0.113.41"),
  );
  const addedDays = await request.post(
    `/api/events/${event.id}/slots?internal=1`,
    post({ key: event.organizerKey, action: "addDays", days: ["2026-12-23"] }, "203.0.113.41"),
  );
  const removed = await request.post(
    `/api/events/${event.id}/slots?internal=1`,
    post({ key: event.organizerKey, action: "remove", slotKey: slotKeys[0] }, "203.0.113.41"),
  );

  // Assert
  expect(missingKey.status()).toBe(401);
  expect(wrongKey.status()).toBe(403);
  expect(badAction.status()).toBe(400);
  expect(addedDays.status()).toBe(200);
  expect(removed.status()).toBe(200);

  // A fixed event has no candidate grid to edit.
  const fixed = await request.post(
    "/api/events?internal=1",
    post(
      {
        title: "[test] API fixed slots",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "fixed",
        fixedBlocks: [{ date: "2026-12-24", startMinutes: 9 * 60, endMinutes: 11 * 60 }],
      },
      "203.0.113.42",
    ),
  );
  const fixedEvent = (await fixed.json()) as { id: string; organizerKey: string };
  const fixedSlots = await request.post(
    `/api/events/${fixedEvent.id}/slots?internal=1`,
    post(
      { key: fixedEvent.organizerKey, action: "add", slotKeys: ["2026-12-24T12:00"] },
      "203.0.113.43",
    ),
  );
  expect(fixed.status()).toBe(200);
  expect(fixedSlots.status()).toBe(400);
  expect(await fixedSlots.json()).toMatchObject({ error: "invalid_slot" });
});

test("availability rejects a blank name and updates the same answer", async ({ request }) => {
  // Arrange
  const created = await request.post(
    "/api/events?internal=1",
    post({ ...FUTURE, title: "[test] API answer" }, "203.0.113.44"),
  );
  const event = (await created.json()) as { id: string; organizerKey: string };
  const loaded = await request.get(`/api/events/${event.id}?internal=1`);
  const { slotKeys } = (await loaded.json()) as { slotKeys: string[] };

  // Act
  const blank = await request.post(
    `/api/events/${event.id}/availability?internal=1`,
    post({ displayName: "  ", answers: { [slotKeys[0]!]: "yes" } }, "203.0.113.45"),
  );
  const first = await request.post(
    `/api/events/${event.id}/availability?internal=1`,
    post(
      { displayName: "API更新", answers: { [slotKeys[0]!]: "yes" }, answersVersion: 3 },
      "203.0.113.46",
    ),
  );
  const saved = (await first.json()) as { id: string };
  const second = await request.post(
    `/api/events/${event.id}/availability?internal=1`,
    post(
      {
        id: saved.id,
        displayName: "API更新後",
        answers: { [slotKeys[0]!]: "maybe" },
        answersVersion: 3,
      },
      "203.0.113.46",
    ),
  );
  const loadedAnswer = await request.get(
    `/api/events/${event.id}/availability?answerId=${saved.id}&internal=1`,
  );
  const missing = await request.post(
    "/api/events/e2eMissing99/availability?internal=1",
    post({ displayName: "誰か", answers: {} }, "203.0.113.47"),
  );
  const tooLong = await request.post(
    `/api/events/${event.id}/availability?internal=1`,
    post({ displayName: "名".repeat(81), answers: { [slotKeys[0]!]: "yes" } }, "203.0.113.49"),
  );

  // Assert
  expect(blank.status()).toBe(400);
  expect(await blank.json()).toMatchObject({ error: "name_required" });
  expect(first.status()).toBe(200);
  expect(second.status()).toBe(200);
  expect(await second.json()).toMatchObject({ ok: true, id: saved.id });
  expect(loadedAnswer.status()).toBe(200);
  expect(await loadedAnswer.json()).toMatchObject({ id: saved.id, displayName: "API更新後" });
  expect(missing.status()).toBe(404);
  expect(tooLong.status()).toBe(400);
  expect(await tooLong.json()).toMatchObject({ error: "name_too_long" });
});

test("edit keeps stored answers when the hours change and still checks the organizer key", async ({
  request,
}) => {
  // Arrange
  const created = await request.post(
    "/api/events?internal=1",
    post(
      {
        title: "[test] 回答を残して時間をずらす",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-12-20",
        rangeEnd: "2026-12-20",
        timeStartMinutes: 17 * 60,
        timeEndMinutes: 18 * 60,
        slotDurationMinutes: 60,
      },
      "203.0.113.48",
    ),
  );
  expect(created.status()).toBe(200);
  const event = (await created.json()) as { id: string; organizerKey: string };
  const yesKey = "2026-12-20T17:00";
  const answered = await request.post(
    `/api/events/${event.id}/availability?internal=1`,
    post(
      { displayName: "田中", answers: { [yesKey]: "yes" }, answersVersion: 3 },
      "203.0.113.58",
    ),
  );
  expect(answered.status()).toBe(200);
  const saved = (await answered.json()) as { id: string };

  // Act — 18:00 replaces 17:00. A wrong key must not write.
  const wrong = await request.patch(
    `/api/events/${event.id}/edit?internal=1`,
    post(
      {
        key: "not-the-key",
        title: "[test] 回答を残して時間をずらす",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-12-20",
        rangeEnd: "2026-12-20",
        timeStartMinutes: 18 * 60,
        timeEndMinutes: 19 * 60,
        slotDurationMinutes: 60,
      },
      "203.0.113.59",
    ),
  );
  const shifted = await request.patch(
    `/api/events/${event.id}/edit?internal=1`,
    post(
      {
        key: event.organizerKey,
        title: "[test] 回答を残して時間をずらす",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-12-20",
        rangeEnd: "2026-12-21",
        timeStartMinutes: 18 * 60,
        timeEndMinutes: 19 * 60,
        slotDurationMinutes: 60,
      },
      "203.0.113.60",
    ),
  );
  const loaded = await request.get(
    `/api/events/${event.id}/availability?answerId=${saved.id}&internal=1`,
  );
  const grid = await request.get(`/api/events/${event.id}?internal=1`);
  const restored = await request.patch(
    `/api/events/${event.id}/edit?internal=1`,
    post(
      {
        key: event.organizerKey,
        title: "[test] 回答を残して時間をずらす",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-12-20",
        rangeEnd: "2026-12-20",
        timeStartMinutes: 17 * 60,
        timeEndMinutes: 18 * 60,
        slotDurationMinutes: 60,
      },
      "203.0.113.61",
    ),
  );
  const back = await request.get(`/api/events/${event.id}?internal=1`);

  // Assert — the yes stays in the database, leaves the grid, then comes back
  expect(wrong.status()).toBe(403);
  expect(shifted.status()).toBe(200);
  expect(await shifted.json()).toMatchObject({ structural: true });
  expect(loaded.status()).toBe(200);
  const hidden = (await loaded.json()) as { displayName: string; answers: Record<string, string> };
  expect(hidden.displayName).toBe("田中");
  expect(hidden.answers[yesKey]).toBeUndefined();
  expect(hidden.answers["2026-12-20T18:00"]).toBe("unanswered");
  const shiftedGrid = (await grid.json()) as { slotKeys: string[] };
  expect(shiftedGrid.slotKeys).not.toContain(yesKey);
  expect(shiftedGrid.slotKeys).toContain("2026-12-20T18:00");
  expect(shiftedGrid.slotKeys).toContain("2026-12-21T18:00");
  expect(restored.status()).toBe(200);
  const restoredGrid = (await back.json()) as { slotKeys: string[] };
  expect(restoredGrid.slotKeys).toContain(yesKey);
  const shown = await request.get(
    `/api/events/${event.id}/availability?answerId=${saved.id}&internal=1`,
  );
  expect(await shown.json()).toMatchObject({
    answers: { [yesKey]: "yes" },
  });
});

test("ics download rejects a range the event does not have", async ({ request }) => {
  // Act
  const missing = await request.get(`/api/events/${BASELINE_EVENT_ID}/ics?internal=1`);
  const bad = await request.get(
    `/api/events/${BASELINE_EVENT_ID}/ics?start=not-a-date&end=2026-12-01T01:00:00.000Z&internal=1`,
  );

  // Assert
  expect(missing.status()).toBe(400);
  expect(bad.status()).toBe(400);
});
