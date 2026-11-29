import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { submitCreateEvent, type CreateFlight } from "./create-flight";

const KEY = "11111111-1111-4111-8111-111111111111";

function createdResponse(): Response {
  return Response.json({
    id: "evtOnce01",
    organizerKey: "organizer-secret",
    createdPath: "/e/evtOnce01/created?key=organizer-secret",
  });
}

describe("create submit flight", () => {
  it("sends one create request when submit runs twice before the first response", async () => {
    // Arrange
    const flight: CreateFlight = { current: false };
    let requests = 0;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let sentKey = "";
    const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
      requests += 1;
      sentKey = String(
        JSON.parse(String(init?.body ?? "{}")).idempotencyKey ?? "",
      );
      await gate;
      return createdResponse();
    }) as typeof fetch;

    // Act — both calls start before either response, the same way a double-click does
    const first = submitCreateEvent(flight, { title: "定例" }, KEY, { fetchImpl });
    const second = submitCreateEvent(flight, { title: "定例" }, KEY, { fetchImpl });
    assert.equal(requests, 1);
    release();
    const [created, ignored] = await Promise.all([first, second]);

    // Assert
    assert.equal(requests, 1);
    assert.equal(sentKey, KEY);
    assert.equal(created.status, "created");
    assert.equal(ignored.status, "ignored");
    if (created.status === "created") {
      assert.equal(created.id, "evtOnce01");
    }
    assert.equal(flight.current, true);
  });

  it("sends another create request after the first one fails", async () => {
    // Arrange
    const flight: CreateFlight = { current: false };
    let requests = 0;
    const fetchImpl = (async () => {
      requests += 1;
      if (requests === 1) {
        return Response.json({ error: "internal_error" }, { status: 500 });
      }
      return createdResponse();
    }) as typeof fetch;

    // Act
    const failed = await submitCreateEvent(flight, { title: "定例" }, KEY, { fetchImpl });
    const created = await submitCreateEvent(flight, { title: "定例" }, KEY, { fetchImpl });

    // Assert — the button can be used again, and the second try is the one that saves
    assert.equal(failed.status, "failed");
    if (failed.status === "failed") assert.equal(failed.error, "internal_error");
    assert.equal(flight.current, true);
    assert.equal(created.status, "created");
    assert.equal(requests, 2);
  });

  it("builds the created path when the response omits the organizer key", async () => {
    // Arrange
    const flight: CreateFlight = { current: false };
    const previous = globalThis.fetch;
    globalThis.fetch = (async () =>
      Response.json({ id: "evtOnce01", error: 500, organizerKey: 1 })) as typeof fetch;

    try {
      // Act
      const created = await submitCreateEvent(flight, { title: "定例" }, KEY);

      // Assert — the id is enough to leave the form; a missing key still builds a path
      assert.equal(created.status, "created");
      if (created.status === "created") {
        assert.equal(created.organizerKey, "");
        assert.equal(created.createdPath, "/e/evtOnce01/created?key=");
      }
    } finally {
      globalThis.fetch = previous;
    }
  });

  it("reports a generic failure when the error field is not text", async () => {
    // Arrange
    const flight: CreateFlight = { current: false };

    // Act
    const failed = await submitCreateEvent(flight, { title: "定例" }, KEY, {
      fetchImpl: (async () => Response.json({ error: 500 }, { status: 500 })) as typeof fetch,
    });

    // Assert
    assert.deepEqual(failed, { status: "failed", error: "generic" });
    assert.equal(flight.current, false);
  });
});
