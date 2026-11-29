import { expect, test } from "./fixtures/coverage";
import { BASELINE_EVENT_ID, BASELINE_ORGANIZER_KEY } from "./fixtures/baseline";

const FUTURE = {
  title: "[test] API",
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
 * The rate-limit key is the first `x-forwarded-for` hop. Specs pass a
 * distinct address so the browser's `unknown` bucket, which the UI creates
 * share, is not exhausted.
 *
 * @param body - JSON body.
 * @param ip - Client address for this call.
 * @returns Playwright request options.
 */
function post(body: unknown, ip: string) {
  return {
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    data: body,
  };
}

test("rejects a create with no title and replays an idempotent create", async ({ request }) => {
  // Arrange
  const missing = await request.post(
    "/api/events?internal=1",
    post({ title: "  " }, "203.0.113.11"),
  );

  // Assert
  expect(missing.status()).toBe(400);
  expect(await missing.json()).toMatchObject({ error: "title_required" });

  // Act — the second POST with the same key returns the first event
  const key = "11111111-1111-4111-8111-111111111111";
  const first = await request.post(
    "/api/events?internal=1",
    post({ ...FUTURE, title: "[test] API idempotent", idempotencyKey: key }, "203.0.113.12"),
  );
  const created = (await first.json()) as { id: string; organizerKey: string };
  const second = await request.post(
    "/api/events?internal=1",
    post({ ...FUTURE, title: "[test] API idempotent", idempotencyKey: key }, "203.0.113.12"),
  );

  // Assert
  expect(first.status()).toBe(200);
  expect(second.status()).toBe(200);
  expect(await second.json()).toMatchObject({ id: created.id, organizerKey: created.organizerKey });
});

test("rejects invalid JSON, an oversized body, and the 11th create from one address", async ({
  request,
}) => {
  // Arrange / Act
  const invalid = await request.fetch("/api/events?internal=1", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.13",
    },
    // A string would be JSON-encoded. The raw bytes are not JSON.
    data: Buffer.from("{"),
  });
  const oversized = await request.post(
    "/api/events?internal=1",
    post({ title: "x".repeat(40_000) }, "203.0.113.14"),
  );

  // Assert
  expect(invalid.status()).toBe(400);
  expect(await invalid.json()).toMatchObject({ error: "invalid_json" });
  expect(oversized.status()).toBe(413);

  // Act — ten creates fit in the window. The eleventh is the rate limit.
  let limited = 0;
  for (let index = 0; index < 11; index += 1) {
    const response = await request.post(
      "/api/events?internal=1",
      post({ ...FUTURE, title: `[test] API rate ${index}` }, "203.0.113.15"),
    );
    if (response.status() === 429) limited += 1;
  }

  // Assert
  expect(limited).toBeGreaterThan(0);
});

test("serves the seeded event and rejects a bad id, a wrong key, and a missing event", async ({
  request,
}) => {
  // Act
  const event = await request.get(`/api/events/${BASELINE_EVENT_ID}?internal=1`);
  const missing = await request.get("/api/events/does-not-exist?internal=1");
  const badId = await request.get("/api/events/bad%20id?internal=1");
  const results = await request.get(
    `/api/events/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}&internal=1`,
  );
  const wrongKey = await request.get(
    `/api/events/${BASELINE_EVENT_ID}/results?key=wrong-key&internal=1`,
  );
  const noKey = await request.get(`/api/events/${BASELINE_EVENT_ID}/results?internal=1`);
  const highlights = await request.get(`/api/events/${BASELINE_EVENT_ID}/highlights?internal=1`);

  // Assert
  expect(event.status()).toBe(200);
  expect(await event.json()).toMatchObject({ id: BASELINE_EVENT_ID, title: "[test] 前提の打ち合わせ" });
  expect(missing.status()).toBe(404);
  expect(badId.status()).toBe(404);
  expect(results.status()).toBe(200);
  expect(wrongKey.status()).toBe(403);
  expect(noKey.status()).toBe(401);
  expect(highlights.status()).toBe(200);
});

test("confirms, clears, and refuses a slot, then downloads the ics file", async ({ request }) => {
  // Arrange — a private event so the seeded confirmed row stays put
  const created = await request.post(
    "/api/events?internal=1",
    post({ ...FUTURE, title: "[test] API confirm" }, "203.0.113.16"),
  );
  expect(created.status()).toBe(200);
  const event = (await created.json()) as { id: string; organizerKey: string };
  const loaded = await request.get(`/api/events/${event.id}?internal=1`);
  const { slotKeys } = (await loaded.json()) as { slotKeys: string[] };
  const slotKey = slotKeys[0];
  expect(slotKey).toBeTruthy();

  // Act
  const bad = await request.post(
    `/api/events/${event.id}/confirm?internal=1`,
    post({ key: event.organizerKey, slotKey: "not-a-slot" }, "203.0.113.17"),
  );
  const confirmed = await request.post(
    `/api/events/${event.id}/confirm?internal=1`,
    post({ key: event.organizerKey, slotKey }, "203.0.113.17"),
  );
  const again = await request.post(
    `/api/events/${event.id}/confirm?internal=1`,
    post({ key: event.organizerKey, slotKey }, "203.0.113.17"),
  );
  const cleared = await request.post(
    `/api/events/${event.id}/confirm?internal=1`,
    post({ key: event.organizerKey, slotKey: null }, "203.0.113.17"),
  );
  const ics = await request.get(
    `/api/events/${BASELINE_EVENT_ID}/ics?start=2026-12-01T00:00:00.000Z&end=2026-12-01T01:00:00.000Z&locale=ja&internal=1`,
  );

  // Assert
  expect(bad.status()).toBe(400);
  expect(confirmed.status()).toBe(200);
  expect(again.status()).toBe(200);
  expect(cleared.status()).toBe(200);
  expect(await cleared.json()).toMatchObject({ confirmedSlot: null });
  expect(ics.status()).toBe(200);
  expect(await ics.text()).toContain("BEGIN:VCALENDAR");
});

test("edits a title, adds a slot, and rejects maybe when the switch is off", async ({ request }) => {
  // Arrange
  const created = await request.post(
    "/api/events?internal=1",
    post({ ...FUTURE, title: "[test] API edit", allowMaybe: false }, "203.0.113.18"),
  );
  const event = (await created.json()) as { id: string; organizerKey: string };
  const loaded = await request.get(`/api/events/${event.id}?internal=1`);
  const { slotKeys } = (await loaded.json()) as { slotKeys: string[] };

  // Act
  const renamed = await request.patch(
    `/api/events/${event.id}/edit?internal=1`,
    post({ key: event.organizerKey, title: "[test] API renamed" }, "203.0.113.19"),
  );
  const added = await request.post(
    `/api/events/${event.id}/slots?internal=1`,
    post(
      { key: event.organizerKey, action: "add", slotKeys: ["2026-12-22T10:00"] },
      "203.0.113.19",
    ),
  );
  const maybe = await request.post(
    `/api/events/${event.id}/availability?internal=1`,
    post(
      {
        displayName: "API田中",
        answers: { [slotKeys[0]!]: "maybe" },
        answersVersion: 3,
      },
      "203.0.113.20",
    ),
  );
  const yes = await request.post(
    `/api/events/${event.id}/availability?internal=1`,
    post(
      {
        displayName: "API田中",
        answers: { [slotKeys[0]!]: "yes" },
        answersVersion: 3,
      },
      "203.0.113.21",
    ),
  );

  // Assert
  expect(renamed.status()).toBe(200);
  expect(added.status()).toBe(200);
  expect(maybe.status()).toBe(400);
  expect(await maybe.json()).toMatchObject({ error: "maybe_disabled" });
  expect(yes.status()).toBe(200);
});

test("stores an analytics event and returns the summary for the e2e key", async ({ request }) => {
  // Arrange
  const denied = await request.get("/api/analytics/summary?internal=1");
  const posted = await request.post(
    "/api/analytics?internal=1",
    post(
      {
        type: "page_view",
        visitorId: "e2e-visitor-0001",
        metadata: { path: "/create", ref: "producthunt" },
      },
      "203.0.113.22",
    ),
  );
  const badType = await request.post(
    "/api/analytics?internal=1",
    post({ type: "not_a_type" }, "203.0.113.23"),
  );

  // Act
  const summary = await request.get(
    "/api/analytics/summary?key=e2e-analytics-key&tz=Asia/Tokyo&internal=1",
    { headers: { authorization: "Bearer e2e-analytics-key" } },
  );

  // Assert
  expect(denied.status()).toBe(401);
  expect(posted.status()).toBe(200);
  expect(badType.status()).toBe(400);
  expect(summary.status()).toBe(200);
  const body = (await summary.json()) as { totals?: unknown };
  expect(body.totals ?? body).toBeTruthy();
});

test("redirects a glued path and a www host without following them off the machine", async ({
  request,
}) => {
  // Act
  const glued = await request.get("/hikaku)?internal=1", { maxRedirects: 0 });
  const www = await request.get("/?internal=1", {
    maxRedirects: 0,
    headers: { host: "www.autoki.app" },
  });
  const cleared = await request.get("/?internal=0", { maxRedirects: 0 });

  // Assert — 308 stays local. internal=0 is a normal 200 that clears the cookie.
  expect(glued.status()).toBe(308);
  expect(glued.headers().location ?? "").toContain("/hikaku");
  expect([200, 308]).toContain(www.status());
  if (www.status() === 308) {
    expect(www.headers().location ?? "").toContain("https://autoki.app/");
  }
  expect(cleared.status()).toBeLessThan(400);
});
