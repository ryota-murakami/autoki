import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { homeEntryAction } from "@/lib/i18n/locale-decision";
import { createdRedirectFromPage } from "@/lib/i18n/paths";

const CREATED = "/ko/e/h1BBVoe69P/created";

/**
 * Headers for a top-level document load. Chrome sends both fetch metadata
 * headers. A missing `sec-fetch-site` is also an arrival.
 */
function documentHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    host: "autoki.app",
    "accept-language": "ja-JP,ja;q=0.9",
    "user-agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "sec-fetch-dest": "document",
    "sec-fetch-site": "none",
    ...extra,
  };
}

function locationPath(response: Response): string | null {
  const location = response.headers.get("location");
  return location ? new URL(location).pathname : null;
}

describe("Japanese home does not become /ko after it has painted", () => {
  it("stays on / for a ja browser and only 307s a fresh arrival when Korean was saved", () => {
    // Arrange — the 12/7 visitor's language column is ja. page_engage on / means the document painted.
    const ja = documentHeaders();
    const savedKorean = documentHeaders({ cookie: "NEXT_LOCALE=ko" });
    const inApp = documentHeaders({ cookie: "NEXT_LOCALE=ko", "sec-fetch-site": "same-origin" });
    const koreanBrowser = documentHeaders({ "accept-language": "ko-KR,ko;q=0.9" });

    // Act
    const painted = proxy(new NextRequest("https://autoki.app/", { headers: ja }));
    const freshSaved = proxy(new NextRequest("https://autoki.app/", { headers: savedKorean }));
    const logo = proxy(new NextRequest("https://autoki.app/", { headers: inApp }));
    const koreanArrival = proxy(new NextRequest("https://autoki.app/", { headers: koreanBrowser }));

    // Assert — a painted / is not this 307. Cookie and Accept-Language ko redirect before HTML.
    assert.equal(painted.status, 200);
    assert.equal(locationPath(painted), null);
    assert.equal(freshSaved.status, 307);
    assert.equal(locationPath(freshSaved), "/ko");
    assert.equal(logo.status, 200);
    assert.equal(locationPath(logo), null);
    assert.equal(koreanArrival.status, 307);
    assert.equal(locationPath(koreanArrival), "/ko");
    assert.deepEqual(
      homeEntryAction({
        pathname: "/",
        acceptLanguage: "ja-JP,ja;q=0.9",
        cookieHeader: null,
        userAgent: ja["user-agent"] ?? null,
        secFetchDest: "document",
        secFetchSite: "none",
      }),
      { type: "stay" },
    );
  });
});

describe("Korean create keeps the Korean created page", () => {
  it("does not drop /ko from /ko/e/:id/created when Japanese is saved", () => {
    // Arrange — create_event always stores path /create. The address bar is the locale.
    const headers = documentHeaders({ cookie: "NEXT_LOCALE=ja" });
    const savedKorean = documentHeaders({ cookie: "NEXT_LOCALE=ko" });
    const created = `https://autoki.app${CREATED}?key=secret`;
    const japaneseCreated = "https://autoki.app/e/h1BBVoe69P/created?key=secret";

    // Act
    const fromKoreanForm = createdRedirectFromPage(
      "/e/h1BBVoe69P/created?key=secret",
      "/ko/create",
      "",
    );
    const fromJapaneseForm = createdRedirectFromPage(
      "/e/h1BBVoe69P/created?key=secret",
      "/create",
      "",
    );
    const stayKorean = proxy(new NextRequest(created, { headers }));
    const stayWhenSavedKorean = proxy(new NextRequest(created, { headers: savedKorean }));
    const stayJapanese = proxy(new NextRequest(japaneseCreated, { headers: savedKorean }));

    // Assert — the API path is unprefixed. The form URL keeps /ko, and the proxy does not strip it.
    assert.equal(fromKoreanForm, "/ko/e/h1BBVoe69P/created?key=secret");
    assert.equal(fromJapaneseForm, "/e/h1BBVoe69P/created?key=secret");
    assert.equal(stayKorean.status, 200);
    assert.equal(locationPath(stayKorean), null);
    assert.equal(stayWhenSavedKorean.status, 200);
    assert.equal(locationPath(stayWhenSavedKorean), null);
    assert.equal(stayJapanese.status, 200);
    assert.equal(locationPath(stayJapanese), null);
    assert.deepEqual(
      homeEntryAction({
        pathname: CREATED,
        acceptLanguage: "ja-JP,ja;q=0.9",
        cookieHeader: "NEXT_LOCALE=ja",
        userAgent: null,
        secFetchDest: "document",
        secFetchSite: "none",
      }),
      { type: "stay" },
    );
  });
});
