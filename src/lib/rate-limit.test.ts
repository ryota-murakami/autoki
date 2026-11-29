import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { isPublicId } from "./public-id";
import { clientKey, resetRateLimitsForTests, takeRateLimit } from "./rate-limit";

describe("write rate limit", () => {
  it("blocks the third create from the same address inside one minute", () => {
    // Arrange
    resetRateLimitsForTests();
    const now = 1_700_000_000_000;

    // Act
    const first = takeRateLimit("spec:create:203.0.113.8", 2, 60_000, now);
    const second = takeRateLimit("spec:create:203.0.113.8", 2, 60_000, now + 1_000);
    const third = takeRateLimit("spec:create:203.0.113.8", 2, 60_000, now + 2_000);

    // Assert
    assert.deepEqual(first, { ok: true });
    assert.deepEqual(second, { ok: true });
    assert.equal(third.ok, false);
    if (third.ok) return;
    assert.equal(third.retryAfterSeconds, 58);
  });

  it("allows another address and a hit after the window", () => {
    // Arrange
    resetRateLimitsForTests();
    const now = 1_700_000_000_000;
    takeRateLimit("spec:answer:203.0.113.9", 1, 60_000, now);

    // Act
    const other = takeRateLimit("spec:answer:203.0.113.10", 1, 60_000, now);
    const later = takeRateLimit("spec:answer:203.0.113.9", 1, 60_000, now + 60_000);

    // Assert
    assert.deepEqual(other, { ok: true });
    assert.deepEqual(later, { ok: true });
  });
});

describe("client address key", () => {
  it("uses the first forwarded hop and ignores a missing header", () => {
    // Arrange
    const forwarded = {
      headers: {
        get(name: string) {
          return name === "x-forwarded-for" ? "203.0.113.4, 10.0.0.1" : null;
        },
      },
    };
    const missing = { headers: { get: () => null } };

    // Act / Assert
    const realIp = {
      headers: {
        get(name: string) {
          return name === "x-real-ip" ? " 2001:db8::1 " : null;
        },
      },
    };
    assert.equal(clientKey(forwarded), "203.0.113.4");
    assert.equal(clientKey(realIp), "2001:db8::1");
    assert.equal(clientKey(missing), "unknown");
  });
});

describe("public ids", () => {
  it("accepts minted ids and rejects quotes or an empty id", () => {
    // Arrange / Act / Assert
    assert.equal(isPublicId("evtSlots01"), true);
    assert.equal(isPublicId("missing"), true);
    assert.equal(isPublicId("1' OR '1'='1"), false);
    assert.equal(isPublicId(""), false);
    assert.equal(isPublicId("a".repeat(33)), false);
  });
});
