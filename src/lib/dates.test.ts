import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  formatCreateCandidatePeriod,
  formatLocalizedDate,
  formatLocalizedDateShort,
  formatLocalizedDay,
} from "./dates";

describe("formatLocalizedDate", () => {
  it("renders Japanese weekday as 10月19日 (月) so JA UI does not show English Mon", () => {
    // Arrange
    const date = "2026-10-19";

    // Act
    const label = formatLocalizedDate(date, "ja");

    // Assert
    assert.equal(label, "10月19日 (月)");
  });

  it("renders English weekday as Oct 19 (Mon) so EN UI is not Japanese-styled", () => {
    // Arrange
    const date = "2026-10-19";

    // Act
    const label = formatLocalizedDate(date, "en");

    // Assert
    assert.equal(label, "Oct 19 (Mon)");
  });

  it("renders Korean weekday as 10월 19일 (월) so KO UI is not English Mon", () => {
    // Arrange
    const date = "2026-10-19";

    // Act
    const label = formatLocalizedDate(date, "ko");

    // Assert
    assert.equal(label, "10월 19일 (월)");
  });
});

describe("formatLocalizedDateShort", () => {
  it("keeps localized weekdays in compact heatmap headers", () => {
    // Arrange
    const date = "2026-10-19";

    // Act / Assert
    assert.equal(formatLocalizedDateShort(date, "ja"), "10/19 (月)");
    assert.equal(formatLocalizedDateShort(date, "en"), "10/19 (Mon)");
    assert.equal(formatLocalizedDateShort(date, "ko"), "10/19 (월)");
  });
});

describe("formatLocalizedDay", () => {
  it("prints a short day with no weekday for the create hint", () => {
    // Arrange
    const date = "2026-12-23";
    const asDate = new Date(2026, 11, 23);

    // Act / Assert
    assert.equal(formatLocalizedDay(date, "ja"), "12月23日");
    assert.equal(formatLocalizedDay(date, "en"), "Dec 23");
    assert.equal(formatLocalizedDay(date, "ko"), "12월 23일");
    assert.equal(formatLocalizedDay(asDate, "ja"), "12月23日");
  });
});

describe("formatCreateCandidatePeriod", () => {
  it("joins a span and keeps one day as a single date", () => {
    // Arrange / Act / Assert
    assert.equal(
      formatCreateCandidatePeriod("2026-12-23", "2026-12-29", "ja"),
      "12月23日〜12月29日",
    );
    assert.equal(
      formatCreateCandidatePeriod("2026-12-23", "2026-12-29", "en"),
      "Dec 23–Dec 29",
    );
    assert.equal(
      formatCreateCandidatePeriod("2026-12-23", "2026-12-29", "ko"),
      "12월 23일–12월 29일",
    );
    assert.equal(formatCreateCandidatePeriod("2026-12-23", "2026-12-23", "ja"), "12月23日");
  });
});
