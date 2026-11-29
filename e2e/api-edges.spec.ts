import { expect, test } from "./fixtures/coverage";
import { BASELINE_EVENT_ID, BASELINE_ORGANIZER_KEY } from "./fixtures/baseline";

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

test("edit refuses a grid change after someone has answered", async ({ request }) => {
  // Arrange — the seeded event already has answers
  const view = await request.get(
    `/api/events/${BASELINE_EVENT_ID}/edit?key=${BASELINE_ORGANIZER_KEY}&internal=1`,
  );
  const wrong = await request.get(
    `/api/events/${BASELINE_EVENT_ID}/edit?key=wrong-key&internal=1`,
  );

  // Act — a new range would drop the stored answers
  const blocked = await request.patch(
    `/api/events/${BASELINE_EVENT_ID}/edit?internal=1`,
    post(
      {
        key: BASELINE_ORGANIZER_KEY,
        title: "[test] 前提の打ち合わせ",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-12-20",
        rangeEnd: "2026-12-21",
        timeStartMinutes: 10 * 60,
        timeEndMinutes: 12 * 60,
        slotDurationMinutes: 60,
        allowMaybe: true,
      },
      "203.0.113.48",
    ),
  );

  // Assert
  expect(view.status()).toBe(200);
  expect(wrong.status()).toBe(403);
  expect(blocked.status()).toBe(409);
  expect(await blocked.json()).toMatchObject({ error: "answers_exist" });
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
