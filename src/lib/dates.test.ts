import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatLocalizedDate, formatLocalizedDateShort } from "./dates";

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
