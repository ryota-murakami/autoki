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

describe("Korean create keeps the form locale, and a document load follows the cookie", () => {
  it("builds /ko/e/:id/created from the Korean form and 307s a later Japanese document", () => {
    // Arrange — create_event always stores path /create. The address bar is the locale.
    const headers = documentHeaders({ cookie: "NEXT_LOCALE=ja" });
    const savedKorean = documentHeaders({ cookie: "NEXT_LOCALE=ko" });
    const flight = documentHeaders({
      cookie: "NEXT_LOCALE=ja",
      "sec-fetch-dest": "empty",
      "sec-fetch-site": "same-origin",
    });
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
    const documentKorean = proxy(new NextRequest(created, { headers }));
    const stayWhenSavedKorean = proxy(new NextRequest(created, { headers: savedKorean }));
    const documentJapanese = proxy(new NextRequest(japaneseCreated, { headers: savedKorean }));
    const replaceFlight = proxy(new NextRequest(created, { headers: flight }));

    // Assert — the form path keeps /ko. A full load follows NEXT_LOCALE. The flight does not.
    assert.equal(fromKoreanForm, "/ko/e/h1BBVoe69P/created?key=secret");
    assert.equal(fromJapaneseForm, "/e/h1BBVoe69P/created?key=secret");
    assert.equal(documentKorean.status, 307);
    assert.equal(documentKorean.headers.get("location"), "https://autoki.app/e/h1BBVoe69P/created?key=secret");
    assert.equal(documentKorean.headers.get("cache-control"), "private, no-store");
    assert.equal(stayWhenSavedKorean.status, 200);
    assert.equal(locationPath(stayWhenSavedKorean), null);
    assert.equal(documentJapanese.status, 307);
    assert.equal(
      documentJapanese.headers.get("location"),
      "https://autoki.app/ko/e/h1BBVoe69P/created?key=secret",
    );
    assert.equal(replaceFlight.status, 200);
    assert.equal(locationPath(replaceFlight), null);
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

describe("event documents follow NEXT_LOCALE and other pages do not", () => {
  it("moves /ko/e and /ko/e/results to Japanese and keeps the query", () => {
    // Arrange
    const headers = documentHeaders({ cookie: "NEXT_LOCALE=ja" });
    const share = "https://autoki.app/ko/e/ZfdO1XKZob?s=copy&internal=1";
    const results = "https://autoki.app/ko/e/ZfdO1XKZob/results?key=secret";

    // Act
    const shareResponse = proxy(new NextRequest(share, { headers }));
    const resultsResponse = proxy(new NextRequest(results, { headers }));

    // Assert
    assert.equal(shareResponse.status, 307);
    assert.equal(shareResponse.headers.get("location"), "https://autoki.app/e/ZfdO1XKZob?s=copy&internal=1");
    assert.equal(shareResponse.cookies.get("autoki_internal")?.value, "1");
    assert.equal(shareResponse.headers.get("vary"), "Cookie");
    assert.equal(resultsResponse.status, 307);
    assert.equal(
      resultsResponse.headers.get("location"),
      "https://autoki.app/e/ZfdO1XKZob/results?key=secret",
    );
  });

  it("keeps /ko when the cookie is ko, and sends an unprefixed event to /en", () => {
    // Arrange
    const korean = documentHeaders({ cookie: "NEXT_LOCALE=ko" });
    const english = documentHeaders({ cookie: "NEXT_LOCALE=en" });
    const bare = documentHeaders();

    // Act
    const stayKorean = proxy(new NextRequest("https://autoki.app/ko/e/ZfdO1XKZob", { headers: korean }));
    const toEnglish = proxy(new NextRequest("https://autoki.app/e/ZfdO1XKZob", { headers: english }));
    const noCookie = proxy(new NextRequest("https://autoki.app/ko/e/ZfdO1XKZob", { headers: bare }));
    const prefetch = proxy(
      new NextRequest("https://autoki.app/ko/e/ZfdO1XKZob", {
        headers: documentHeaders({ cookie: "NEXT_LOCALE=ja", purpose: "prefetch" }),
      }),
    );
    const inApp = proxy(
      new NextRequest("https://autoki.app/ko/e/ZfdO1XKZob", {
        headers: documentHeaders({ cookie: "NEXT_LOCALE=ja", "sec-fetch-site": "same-origin" }),
      }),
    );
    const curl = proxy(
      new NextRequest("https://autoki.app/ko/e/ZfdO1XKZob/results?key=secret", {
        headers: { host: "autoki.app", cookie: "NEXT_LOCALE=ja" },
      }),
    );

    // Assert — a switch back to ko is not undone. No cookie means the URL language.
    assert.equal(stayKorean.status, 200);
    assert.equal(locationPath(stayKorean), null);
    assert.equal(toEnglish.status, 307);
    assert.equal(toEnglish.headers.get("location"), "https://autoki.app/en/e/ZfdO1XKZob");
    assert.equal(noCookie.status, 200);
    assert.equal(locationPath(noCookie), null);
    assert.equal(prefetch.status, 200);
    assert.equal(locationPath(prefetch), null);
    assert.equal(inApp.status, 200);
    assert.equal(locationPath(inApp), null);
    assert.equal(curl.status, 307);
    assert.equal(curl.headers.get("location"), "https://autoki.app/e/ZfdO1XKZob/results?key=secret");
  });

  it("does not move the blog, a time-difference page, /create, or an event image", () => {
    // Arrange
    const headers = documentHeaders({
      cookie: "NEXT_LOCALE=ja",
      "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    });
    const crawlerWithoutCookie = documentHeaders({
      "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    });

    // Act
    const blog = proxy(new NextRequest("https://autoki.app/blog/2026-10-22-hello", { headers }));
    const jisa = proxy(new NextRequest("https://autoki.app/jisa/tokyo-seoul", { headers }));
    const create = proxy(new NextRequest("https://autoki.app/ko/create", { headers }));
    const image = proxy(
      new NextRequest("https://autoki.app/ko/e/ZfdO1XKZob/opengraph-image", { headers }),
    );
    const crawler = proxy(
      new NextRequest("https://autoki.app/ko/e/ZfdO1XKZob", { headers: crawlerWithoutCookie }),
    );

    // Assert
    assert.equal(blog.status, 200);
    assert.equal(locationPath(blog), null);
    assert.equal(jisa.status, 200);
    assert.equal(locationPath(jisa), null);
    assert.equal(create.status, 200);
    assert.equal(locationPath(create), null);
    assert.equal(image.status, 200);
    assert.equal(locationPath(image), null);
    assert.equal(crawler.status, 200);
    assert.equal(locationPath(crawler), null);
  });
});
