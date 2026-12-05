import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { canonicalRedirectUrl } from "./www-redirect";
import { gluedPathRedirectUrl, recoverGluedPath } from "./glued-path";

const GLUED_HOME = "/)も比較する価値があります。";
const GLUED_HOME_ENCODED =
  "/)%E3%82%82%E6%AF%94%E8%BC%83%E3%81%99%E3%82%8B%E4%BE%A1%E5%80%A4%E3%81%8C%E3%81%82%E3%82%8A%E3%81%BE%E3%81%99%E3%80%82";

describe("recoverGluedPath", () => {
  it("sends a Japanese sentence glued onto the home URL to /", () => {
    // Arrange
    const decoded = GLUED_HOME;
    const encoded = GLUED_HOME_ENCODED;

    // Act
    const fromDecoded = recoverGluedPath(decoded);
    const fromEncoded = recoverGluedPath(encoded);

    // Assert
    assert.equal(fromDecoded, "/");
    assert.equal(fromEncoded, "/");
  });

  it("sends /ja/create) /ja/demo。 and /ja/hikaku) to those pages", () => {
    // Arrange / Act / Assert
    assert.equal(recoverGluedPath("/ja/create)"), "/ja/create");
    assert.equal(recoverGluedPath("/ja/demo。"), "/ja/demo");
    assert.equal(recoverGluedPath("/ja/hikaku)"), "/ja/hikaku");
    assert.equal(recoverGluedPath("/hikaku)"), "/hikaku");
    assert.equal(recoverGluedPath("/ja/demo%E3%80%82"), "/ja/demo");
  });

  it("strips quotes, commas, bangs, brackets, and spaces glued onto /ja/create", () => {
    // Arrange
    const cases = [
      ["/ja/create]", "/ja/create"],
      ["/ja/create.", "/ja/create"],
      ["/ja/create,", "/ja/create"],
      ["/ja/create、", "/ja/create"],
      ["/ja/create」", "/ja/create"],
      ["/ja/create）", "/ja/create"],
      ["/ja/create!", "/ja/create"],
      ['/ja/create"', "/ja/create"],
      ["/ja/create'", "/ja/create"],
      ["/ja/create`", "/ja/create"],
      ["/ja/create”", "/ja/create"],
      ["/ja/create more text", "/ja/create"],
      ["/ja/create%20more", "/ja/create"],
      ["/ja/create！続き", "/ja/create"],
      ["/create)", "/create"],
      ["/en)本文", "/en"],
      ["/ko)", "/ko"],
      ["/ko/create)", "/ko/create"],
      ["/ko/use-cases)", "/ko/use-cases"],
      ["/ko/use-cases/songnyeonhoe)", "/ko/use-cases/songnyeonhoe"],
    ] as const;

    // Act / Assert
    for (const [incoming, expected] of cases) {
      assert.equal(recoverGluedPath(incoming), expected);
    }
  });

  it("sends glued / and event paths to the clean URL and keeps - and _ in the id", () => {
    // Arrange
    const id = "abc-def_01";

    // Act / Assert
    assert.equal(recoverGluedPath(`/ja/e/${id})`), `/ja/e/${id}`);
    assert.equal(recoverGluedPath(`/ja/e/${id}/results。続き`), `/ja/e/${id}/results`);
    assert.equal(recoverGluedPath(`/e/${id}/results)`), `/e/${id}/results`);
    assert.equal(recoverGluedPath(`/ko/e/${id}/results)`), `/ko/e/${id}/results`);
    assert.equal(recoverGluedPath(`/ja/e/${id}/created!`), `/ja/e/${id}/created`);
    assert.equal(recoverGluedPath(`/ja/e/${id}/edit]`), `/ja/e/${id}/edit`);
    assert.equal(recoverGluedPath(`/ja/e/${id}`), null);
    assert.equal(recoverGluedPath(`/ja/e/${id}/results`), null);
    assert.equal(recoverGluedPath(`/e/${"a".repeat(32)}/edit)`), `/e/${"a".repeat(32)}/edit`);
    assert.equal(recoverGluedPath(`/ja/e/${"a".repeat(33)})`), null);
  });

  it("leaves real public paths unchanged", () => {
    // Arrange
    const paths = [
      "/",
      "/ja/create",
      "/ja/demo",
      "/ja/hikaku",
      "/",
      "/create",
      "/demo",
      "/llms.txt",
      "/ja/blog/feed.xml",
      "/blog/feed.xml",
      "/robots.txt",
      "/sitemap.xml",
      "/ja/jisa/tokyo-new-york",
      "/time-difference/tokyo-new-york",
      "/ja/jisa/keisan",
      "/meeting-planner",
      "/ja/hikaku/doodle",
      "/ja/blog/2026-10-22-hello",
      "/ja/e/abc-def_01",
      "/ja/e/abc_def/results",
    ];

    // Act / Assert
    for (const path of paths) {
      assert.equal(recoverGluedPath(path), null);
    }
  });

  it("leaves /api and /_next alone, including junk glued onto them", () => {
    // Arrange / Act / Assert
    assert.equal(recoverGluedPath("/api/analytics/summary"), null);
    assert.equal(recoverGluedPath("/api/analytics/summary)"), null);
    assert.equal(recoverGluedPath("/api)"), null);
    assert.equal(recoverGluedPath("/_next/static/chunks/main.js"), null);
    assert.equal(recoverGluedPath("/_next/static)"), null);
    assert.equal(recoverGluedPath("/favicon.ico"), null);
    assert.equal(recoverGluedPath("/media/autoki-demo-vertical.mp4"), null);
    assert.equal(recoverGluedPath("/.well-known/security.txt"), null);
    assert.equal(recoverGluedPath("/.env"), null);
  });

  it("does not invent a page when the cut is still not a route", () => {
    // Arrange / Act / Assert
    assert.equal(recoverGluedPath("/not-a-page)"), null);
    assert.equal(recoverGluedPath("/ja/hikaku/not-a-real-tool)"), null);
    assert.equal(recoverGluedPath("/ja/create-extra)"), null);
    assert.equal(recoverGluedPath("/ja/e/abc/unknown)"), null);
    assert.equal(recoverGluedPath("/ja/blog/not-a-post)"), null);
    assert.equal(recoverGluedPath("/ja/blog/2099-01-01-not-published)"), null);
    assert.equal(recoverGluedPath("/blog/2026-11-01-coal-mochi)"), null);
  });

  it("recovers a published diary post and a dotted file when the junk comes after the extension", () => {
    // Arrange / Act / Assert
    assert.equal(recoverGluedPath("/ja/blog/2026-10-22-hello)"), "/ja/blog/2026-10-22-hello");
    assert.equal(
      recoverGluedPath("/blog/2026-11-01-giant-kites。"),
      "/blog/2026-11-01-giant-kites",
    );
    assert.equal(recoverGluedPath("/ja/blog/2026-11-01-coal-mochi)"), "/ja/blog/2026-11-01-coal-mochi");
    assert.equal(recoverGluedPath("/llms.txt)"), "/llms.txt");
    assert.equal(recoverGluedPath("/ja/blog/feed.xml)"), "/ja/blog/feed.xml");
    assert.equal(recoverGluedPath("/robots.txt."), "/robots.txt");
  });
});

describe("gluedPathRedirectUrl", () => {
  it("keeps the query string and stays on the same origin", () => {
    // Arrange
    const incoming = new URL(
      `https://autoki.app${GLUED_HOME_ENCODED}?ref=chatgpt&utm_source=chatgpt`,
    );

    // Act
    const home = gluedPathRedirectUrl(incoming);
    const create = gluedPathRedirectUrl(new URL("https://autoki.app/ja/create)?ref=chatgpt"));

    // Assert
    assert.equal(home?.href, "https://autoki.app/?ref=chatgpt&utm_source=chatgpt");
    assert.equal(home?.origin, "https://autoki.app");
    assert.equal(create?.href, "https://autoki.app/ja/create?ref=chatgpt");
    assert.equal(create?.origin, incoming.origin);
  });

  it("does not redirect a clean URL or an off-site trick", () => {
    // Arrange
    const clean = new URL("https://autoki.app/ja/create?template=bonenkai");
    const tricks = [
      "https://autoki.app//evil.com)",
      "https://autoki.app/\\evil.com)",
      "https://autoki.app/@evil.com)",
      "https://autoki.app/ja/create/../../evil.com)",
      "https://autoki.app/%2F%2Fevil.com)",
      "https://autoki.app/%2e%2e/evil.com)",
    ];

    // Act
    const cleanResult = gluedPathRedirectUrl(clean);

    // Assert
    assert.equal(cleanResult, null);
    for (const href of tricks) {
      const location = gluedPathRedirectUrl(new URL(href));
      assert.equal(location, null, href);
    }
  });

  it("cleans the path before the www host is canonicalized", () => {
    // Arrange
    const incoming = new URL("https://www.autoki.app/ja/hikaku)?utm=chatgpt");

    // Act
    const cleaned = gluedPathRedirectUrl(incoming);
    const canonical = canonicalRedirectUrl("www.autoki.app", cleaned ?? incoming, {
      vercelEnv: "production",
    });

    // Assert
    assert.equal(cleaned?.href, "https://www.autoki.app/ja/hikaku?utm=chatgpt");
    assert.equal(canonical?.href, "https://autoki.app/ja/hikaku?utm=chatgpt");
  });
});

describe("proxy glued paths", () => {
  it("308s glued public paths and leaves /api and a real page alone", () => {
    // Arrange
    const glued = new NextRequest(new URL(`https://autoki.app${GLUED_HOME_ENCODED}?ref=chatgpt`));
    const create = new NextRequest(new URL("https://autoki.app/ja/create)"));
    const demo = new NextRequest(new URL("https://autoki.app/ja/demo。"));
    const hikaku = new NextRequest(new URL("https://autoki.app/ja/hikaku)"));
    const home = new NextRequest(new URL("https://autoki.app/"));
    const api = new NextRequest(new URL("https://autoki.app/api/analytics/summary"));

    // Act
    const gluedResponse = proxy(glued);
    const createResponse = proxy(create);
    const demoResponse = proxy(demo);
    const hikakuResponse = proxy(hikaku);
    const homeResponse = proxy(home);
    const apiResponse = proxy(api);

    // Assert
    assert.equal(gluedResponse.status, 308);
    assert.equal(gluedResponse.headers.get("location"), "https://autoki.app/?ref=chatgpt");
    assert.equal(createResponse.status, 308);
    assert.equal(createResponse.headers.get("location"), "https://autoki.app/ja/create");
    assert.equal(demoResponse.status, 308);
    assert.equal(demoResponse.headers.get("location"), "https://autoki.app/ja/demo");
    assert.equal(hikakuResponse.status, 308);
    assert.equal(hikakuResponse.headers.get("location"), "https://autoki.app/ja/hikaku");
    assert.equal(homeResponse.status, 200);
    assert.equal(homeResponse.headers.get("location"), null);
    assert.equal(apiResponse.status, 200);
    assert.equal(apiResponse.headers.get("location"), null);
  });

  it("sends an arrival at / to the saved language and leaves /ja/create in Japanese", () => {
    // Arrange — the switcher stored ko. Opening the site root is an arrival. /ja/create is not.
    const headers = {
      host: "autoki.app",
      "accept-language": "ja-JP,ja;q=0.9",
      cookie: "NEXT_LOCALE=ko",
      "sec-fetch-dest": "document",
      "sec-fetch-site": "none",
    };
    const home = new NextRequest("https://autoki.app/?internal=1", { headers });
    const create = new NextRequest("https://autoki.app/ja/create?internal=1", { headers });
    const inAppHome = new NextRequest("https://autoki.app/", {
      headers: { ...headers, "sec-fetch-site": "same-origin" },
    });

    // Act
    const homeResponse = proxy(home);
    const createResponse = proxy(create);
    const inAppResponse = proxy(inAppHome);

    // Assert — 12/4 was /ja/create becoming /ko/create. Only a fresh / follows the cookie.
    assert.equal(homeResponse.status, 307);
    assert.equal(homeResponse.headers.get("location"), "https://autoki.app/ko?internal=1");
    assert.equal(createResponse.status, 200);
    assert.equal(createResponse.headers.get("location"), null);
    assert.equal(inAppResponse.status, 200);
    assert.equal(inAppResponse.headers.get("location"), null);
  });

  it("sends a Japanese browser from /create to /ja/create on localhost", () => {
    // Arrange — Playwright opens the E2E server as localhost. The hop is public.
    const request = new NextRequest("http://localhost:43123/create?internal=1", {
      headers: {
        host: "localhost:43123",
        "accept-language": "ja",
        "sec-fetch-dest": "document",
      },
    });

    // Act
    const response = proxy(request);

    // Assert
    assert.equal(response.status, 307);
    assert.equal(response.headers.get("location"), "http://localhost:43123/ja/create?internal=1");
  });

  it("does not redirect /ko when Accept-Language is Japanese", () => {
    // Arrange — an explicit Korean URL stays Korean for crawlers and for readers
    const ko = new NextRequest("https://autoki.app/ko/create", {
      headers: {
        host: "autoki.app",
        "accept-language": "ja-JP,ja;q=0.9",
        cookie: "NEXT_LOCALE=ja",
      },
    });

    // Act
    const response = proxy(ko);

    // Assert
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("location"), null);
  });
});

describe("glued marks the URL parser would hide", () => {
  it("recovers /ja/create when a broken percent leaves a literal %20", () => {
    // Arrange
    const pathname = "/ja/create%20%";

    // Act
    const recovered = recoverGluedPath(pathname);
    const redirect = gluedPathRedirectUrl(new URL("https://autoki.app/ja/create%20%"));

    // Assert
    assert.equal(recovered, "/ja/create");
    assert.equal(redirect?.pathname, "/ja/create");
    assert.equal(redirect?.origin, "https://autoki.app");
  });

  it("leaves a backslash, a dot segment, and junk glued onto /_next alone", () => {
    // Act / Assert
    assert.equal(recoverGluedPath("/ja/create\\more"), null);
    assert.equal(recoverGluedPath("/http://evil"), null);
    assert.equal(recoverGluedPath("/foo/..)"), null);
    assert.equal(recoverGluedPath("/_next)"), null);
    assert.equal(recoverGluedPath("/ja/create/"), null);
    assert.equal(recoverGluedPath("/ja/create%ZZ"), null);
  });
});
