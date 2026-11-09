import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { englishHomeSeason } from "@/lib/home-season";

describe("English homepage season", () => {
  test("shows Friendsgiving on Thanksgiving and the holiday party banner the next day", () => {
    // Arrange — noon and late evening in US Eastern (UTC-5 in late November).
    const thanksgivingAfternoon = new Date("2026-11-26T17:00:00.000Z");
    const stillThanksgivingNight = new Date("2026-11-27T04:30:00.000Z");
    const morningAfter = new Date("2026-11-27T17:00:00.000Z");

    // Act
    const onThanksgiving = englishHomeSeason(thanksgivingAfternoon);
    const onThanksgivingNight = englishHomeSeason(stillThanksgivingNight);
    const onTheNextDay = englishHomeSeason(morningAfter);

    // Assert — 11/26 is Friendsgiving, including after UTC midnight. 11/27 is not.
    assert.equal(onThanksgiving, "friendsgiving");
    assert.equal(onThanksgivingNight, "friendsgiving");
    assert.equal(onTheNextDay, "holiday-party");
  });

  test("follows the fourth Thursday of November in 2027", () => {
    // Arrange — 2027-11-25 is the fourth Thursday. The 26th is a Friday.
    const thanksgiving = new Date("2027-11-25T17:00:00.000Z");
    const dayAfter = new Date("2027-11-26T17:00:00.000Z");

    // Act
    const onThanksgiving = englishHomeSeason(thanksgiving);
    const onNovember26 = englishHomeSeason(dayAfter);

    // Assert
    assert.equal(onThanksgiving, "friendsgiving");
    assert.equal(onNovember26, "holiday-party");
  });

  test("shows Friendsgiving from November 1 through Thanksgiving, then the holiday party banner", () => {
    // Arrange
    const endOfOctober = new Date("2026-10-31T16:00:00.000Z");
    const novemberFirst = new Date("2026-11-01T17:00:00.000Z");
    const december = new Date("2026-12-01T17:00:00.000Z");
    const nextOctober = new Date("2027-10-31T16:00:00.000Z");

    // Act / Assert
    assert.equal(englishHomeSeason(endOfOctober), "holiday-party");
    assert.equal(englishHomeSeason(novemberFirst), "friendsgiving");
    assert.equal(englishHomeSeason(december), "holiday-party");
    assert.equal(englishHomeSeason(nextOctober), "holiday-party");
  });
});
