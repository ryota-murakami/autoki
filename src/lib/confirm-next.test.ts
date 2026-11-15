import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { confirmedInvite, confirmNext } from "@/lib/confirm-next";
import { getMessages } from "@/lib/i18n/messages";

describe("confirmNext", () => {
  it("asks the organizer to confirm the top overlap once someone has answered", () => {
    // Arrange
    const input = {
      dateMode: "range",
      responseCount: 4,
      confirmedSlot: null,
      bestSlotKey: "2026-10-28T18:00",
    };

    // Act
    const next = confirmNext(input);

    // Assert
    assert.deepEqual(next, { kind: "confirm", slotKey: "2026-10-28T18:00" });
  });

  it("moves a confirmed event on to telling participants", () => {
    // Arrange
    const input = {
      dateMode: "datetimes",
      responseCount: 2,
      confirmedSlot: "2026-10-28T19:00",
      bestSlotKey: "2026-10-28T18:00",
    };

    // Act
    const next = confirmNext(input);

    // Assert — the saved choice wins over a higher-scoring row
    assert.deepEqual(next, { kind: "share", slotKey: "2026-10-28T19:00" });
  });

  it("keeps collecting replies when nobody has answered or nothing scored", () => {
    // Arrange
    const empty = {
      dateMode: "range",
      responseCount: 0,
      confirmedSlot: null,
      bestSlotKey: null,
    };
    const allNo = {
      dateMode: "specific",
      responseCount: 3,
      confirmedSlot: null,
      bestSlotKey: null,
    };

    // Act / Assert
    assert.deepEqual(confirmNext(empty), { kind: "collect" });
    assert.deepEqual(confirmNext(allNo), { kind: "collect" });
  });

  it("does not ask to confirm a slot on a fixed-time attendance event", () => {
    // Arrange
    const input = {
      dateMode: "fixed",
      responseCount: 5,
      confirmedSlot: null,
      bestSlotKey: "2026-10-28T18:00",
    };

    // Act
    const next = confirmNext(input);

    // Assert
    assert.deepEqual(next, { kind: "collect" });
  });
});

describe("confirmedInvite", () => {
  it("names the time and the link in both languages", () => {
    // Arrange
    const whenLabel = "10月28日(水) 18:00–19:00 (日本標準時)";
    const url = "https://autoki.app/e/abc?s=copy";

    // Act / Assert — a missing placeholder would ship a broken paste
    for (const locale of ["ja", "en"] as const) {
      const calendar = getMessages(locale).calendar;
      const text = confirmedInvite({
        title: "定例",
        whenLabel,
        url,
        withTitle: calendar.decidedInviteWithTitle,
        plain: calendar.decidedInvite,
      });
      assert.match(text, /定例/);
      assert.match(text, /18:00/);
      assert.match(text, /s=copy/);
      assert.equal(text.includes("utm_source"), false);
      assert.equal(text.includes("{title}"), false);
      assert.equal(text.includes("{when}"), false);
      assert.equal(text.includes("{url}"), false);
      assert.equal(text.includes("メールを送りました"), false);
      assert.equal(text.includes("emailed everyone"), false);
    }
  });

  it("drops the title line when the event name is blank", () => {
    // Arrange
    const calendar = getMessages("en").calendar;

    // Act
    const text = confirmedInvite({
      title: "   ",
      whenLabel: "Wed, Oct 28, 6:00–7:00 PM",
      url: "https://autoki.app/e/abc",
      withTitle: calendar.decidedInviteWithTitle,
      plain: calendar.decidedInvite,
    });

    // Assert
    assert.equal(text.startsWith("The time is set."), true);
    assert.match(text, /Wed, Oct 28/);
    assert.match(text, /https:\/\/autoki\.app\/e\/abc/);
    assert.equal(text.includes("“"), false);
  });
});
