import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { getMessages } from "@/lib/i18n/messages";

describe("timezoneAutoHint", () => {
  it("tells each locale that times follow the viewer and can be switched", () => {
    // Arrange
    const japanese = getMessages("ja");
    const english = getMessages("en");
    const korean = getMessages("ko");

    // Act / Assert — answer and results share the same one-line hint
    assert.equal(
      japanese.share.timezoneAutoHint,
      "現地時間で自動表示されます。いつでも切り替えられます。",
    );
    assert.equal(japanese.results.timezoneAutoHint, japanese.share.timezoneAutoHint);
    assert.equal(
      english.share.timezoneAutoHint,
      "Shown in each viewer's local time. Switch anytime.",
    );
    assert.equal(english.results.timezoneAutoHint, english.share.timezoneAutoHint);
    assert.equal(
      korean.share.timezoneAutoHint,
      "각자 현지 시간으로 자동 표시됩니다. 언제든 바꿀 수 있어요.",
    );
    assert.equal(korean.results.timezoneAutoHint, korean.share.timezoneAutoHint);
  });
});
