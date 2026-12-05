import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { guardLocale, pickLocale } from "@/lib/i18n/locale-gate";

const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    (error as { digest?: string }).digest === NOT_FOUND
  );
}

describe("locale segment gate", () => {
  it("picks the screen for the URL and 404s a language that has no document", () => {
    // Arrange
    const pages = { ja: "ja-home", en: "en-home", ko: "ko-home" };
    const noKorean = { ja: "ja-blog", en: "en-blog" };

    // Act / Assert
    assert.equal(pickLocale("ja", pages), "ja-home");
    assert.equal(pickLocale("en", pages), "en-home");
    assert.equal(pickLocale("ko", pages), "ko-home");
    assert.equal(pickLocale(undefined, pages), "ja-home");
    assert.equal(pickLocale("", pages), "ja-home");
    assert.equal(pickLocale("en", noKorean), "en-blog");
    assert.throws(() => pickLocale("ko", noKorean), isNotFound);
    assert.throws(() => pickLocale("fr", pages), isNotFound);
  });

  it("keeps a segment on the languages that have that document", () => {
    // Arrange / Act / Assert — missing locale is a unit render of the file's own screen
    guardLocale(undefined, ["ja"]);
    guardLocale("", ["ja"]);
    guardLocale("ja", ["ja"]);
    guardLocale("en", ["en", "ko"]);
    guardLocale("ko", ["en", "ko"]);
    assert.throws(() => guardLocale("en", ["ja"]), isNotFound);
    assert.throws(() => guardLocale("fr", ["ja", "en", "ko"]), isNotFound);
  });
});
