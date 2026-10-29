import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { organizerKeyMatches, secretsEqual } from "./secrets";

describe("secret comparison", () => {
  it("accepts the organizer key and rejects a different string of the same length", () => {
    // Arrange
    const key = "organizer-secret";

    // Act
    const match = secretsEqual(key, key);
    const mismatch = secretsEqual("xxxxxxxxxxxxxxxx", key);

    // Assert
    assert.equal(match, true);
    assert.equal(mismatch, false);
    assert.equal("xxxxxxxxxxxxxxxx".length, 16);
  });

  it("rejects an empty guess and a megabyte-sized guess", () => {
    // Arrange
    const key = "organizer-secret";

    // Act / Assert
    assert.equal(secretsEqual("", key), false);
    assert.equal(secretsEqual(key, ""), false);
    assert.equal(organizerKeyMatches(key, "x".repeat(10_000)), false);
    assert.equal(organizerKeyMatches(key, 12), false);
  });
});
