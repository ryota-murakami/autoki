import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  initialOrganizerTimezone,
  shouldRevealTimezone,
} from "./create-timezone";

describe("create form time zone", () => {
  it("starts a same-zone event in the creator's zone with the picker closed", () => {
    // Arrange
    const detected = "America/New_York";

    // Act
    const zone = initialOrganizerTimezone(detected, null);
    const open = shouldRevealTimezone({
      organizerZone: zone,
      detectedZone: detected,
      prefillTimezone: null,
      withTimezone: null,
    });

    // Assert
    assert.equal(zone, "America/New_York");
    assert.equal(open, false);
  });

  it("keeps the picker closed when a time-difference link only repeats the creator's zone", () => {
    // Arrange
    const detected = "Asia/Tokyo";

    // Act
    const zone = initialOrganizerTimezone(detected, "Asia/Tokyo");
    const open = shouldRevealTimezone({
      organizerZone: zone,
      detectedZone: detected,
      prefillTimezone: "Asia/Tokyo",
      withTimezone: null,
    });

    // Assert
    assert.equal(zone, "Asia/Tokyo");
    assert.equal(open, false);
  });

  it("opens the picker when a guest city is in another zone", () => {
    // Arrange
    const detected = "Asia/Tokyo";

    // Act
    const zone = initialOrganizerTimezone(detected, "Asia/Tokyo");
    const open = shouldRevealTimezone({
      organizerZone: zone,
      detectedZone: detected,
      prefillTimezone: "Asia/Tokyo",
      withTimezone: "America/New_York",
    });

    // Assert
    assert.equal(zone, "Asia/Tokyo");
    assert.equal(open, true);
  });

  it("opens the picker when the suggested zone is not the creator's zone", () => {
    // Arrange
    const detected = "America/New_York";

    // Act
    const zone = initialOrganizerTimezone(detected, "Asia/Tokyo");
    const open = shouldRevealTimezone({
      organizerZone: zone,
      detectedZone: detected,
      prefillTimezone: "Asia/Tokyo",
      withTimezone: "America/New_York",
    });

    // Assert
    assert.equal(zone, "Asia/Tokyo");
    assert.equal(open, true);
  });

  it("uses Tokyo and keeps the picker closed when the browser reports UTC", () => {
    // Arrange
    const detected = "UTC";

    // Act
    const zone = initialOrganizerTimezone(detected, null);
    const open = shouldRevealTimezone({
      organizerZone: zone,
      detectedZone: detected,
      prefillTimezone: null,
      withTimezone: null,
    });

    // Assert
    assert.equal(zone, "Asia/Tokyo");
    assert.equal(open, false);
  });
});
