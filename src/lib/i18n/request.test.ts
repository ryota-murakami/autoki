import assert from "node:assert/strict";
import { describe, it } from "vitest";
import requestConfig, { isRoutingLocale } from "@/lib/i18n/request";
import { getMessages } from "@/lib/i18n/messages";

const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    (error as { digest?: string }).digest === NOT_FOUND
  );
}

describe("next-intl request config", () => {
  it("loads the catalog for the locale segment", async () => {
    // Arrange / Act
    const japanese = await requestConfig({
      locale: "ja",
      requestLocale: Promise.resolve("en"),
    });
    const fromSegment = await requestConfig({
      requestLocale: Promise.resolve("ko"),
    });
    const fromEmptyOverride = await requestConfig({
      locale: "",
      requestLocale: Promise.resolve("en"),
    });

    // Assert — an explicit locale wins over the segment
    assert.equal(japanese.locale, "ja");
    assert.equal(japanese.messages, getMessages("ja"));
    assert.equal(fromSegment.locale, "ko");
    assert.equal(fromSegment.messages, getMessages("ko"));
    assert.equal(fromEmptyOverride.locale, "en");
    assert.equal(isRoutingLocale("en"), true);
    assert.equal(isRoutingLocale("ja"), true);
    assert.equal(isRoutingLocale("ko"), true);
    assert.equal(isRoutingLocale("fr"), false);
  });

  it("404s a segment that is not ja, en, or ko", async () => {
    // Arrange / Act / Assert
    await assert.rejects(
      async () => requestConfig({ locale: "fr", requestLocale: Promise.resolve("ja") }),
      isNotFound,
    );
    await assert.rejects(
      async () => requestConfig({ requestLocale: Promise.resolve(undefined) }),
      isNotFound,
    );
    await assert.rejects(
      async () => requestConfig({ requestLocale: Promise.resolve("zh") }),
      isNotFound,
    );
  });
});