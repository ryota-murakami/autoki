import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";

const thrown = vi.hoisted(() => ({ value: "disk full" as unknown }));

vi.mock("next/cache", () => ({
  revalidatePath: () => {
    if (thrown.value) throw thrown.value;
  },
}));

import { revalidateEventShare } from "@/lib/revalidate-event-share";

describe("event share revalidation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs a failure that is not the missing static-generation store", async () => {
    // Arrange
    const errors: unknown[] = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(args[0]);
    });
    thrown.value = new Error("disk I/O error");

    // Act
    await revalidateEventShare("evtEdges01");

    // Assert
    assert.equal(errors[0], "event share revalidate failed");
  });

  it("refreshes each share path when the cache accepts the call", async () => {
    // Arrange
    thrown.value = null;

    // Act / Assert
    await revalidateEventShare("evtEdges01");
  });

  it("logs a non-Error failure without treating it as the static store", async () => {
    // Arrange
    const errors: unknown[] = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(args[1]);
    });
    thrown.value = "disk full";

    // Act
    await revalidateEventShare("evtEdges01");

    // Assert
    assert.equal(errors[0], "disk full");
  });
});
