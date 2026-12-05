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

  it("sends /create) /demo。 and /hikaku) to those pages", () => {
    // Arrange / Act / Assert
    assert.equal(recoverGluedPath("/create)"), "/create");
    assert.equal(recoverGluedPath("/demo。"), "/demo");
    assert.equal(recoverGluedPath("/hikaku)"), "/hikaku");
    assert.equal(recoverGluedPath("/demo%E3%80%82"), "/demo");
  });

  it("strips quotes, commas, bangs, brackets, and spaces glued onto /create", () => {
    // Arrange
    const cases = [
      ["/create]", "/create"],
      ["/create.", "/create"],
      ["/create,", "/create"],
      ["/create、", "/create"],
      ["/create」", "/create"],
      ["/create）", "/create"],
      ["/create!", "/create"],
      ['/create"', "/create"],
      ["/create'", "/create"],
      ["/create`", "/create"],
      ["/create”", "/create"],
      ["/create more text", "/create"],
      ["/create%20more", "/create"],
      ["/create！続き", "/create"],
      ["/en/create)", "/en/create"],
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

  it("sends glued /en and event paths to the clean URL and keeps - and _ in the id", () => {
    // Arrange
    const id = "abc-def_01";

    // Act / Assert
    assert.equal(recoverGluedPath(`/e/${id})`), `/e/${id}`);
    assert.equal(recoverGluedPath(`/e/${id}/results。続き`), `/e/${id}/results`);
    assert.equal(recoverGluedPath(`/en/e/${id}/results)`), `/en/e/${id}/results`);
    assert.equal(recoverGluedPath(`/ko/e/${id}/results)`), `/ko/e/${id}/results`);
    assert.equal(recoverGluedPath(`/e/${id}/created!`), `/e/${id}/created`);
    assert.equal(recoverGluedPath(`/e/${id}/edit]`), `/e/${id}/edit`);
    assert.equal(recoverGluedPath(`/e/${id}`), null);
    assert.equal(recoverGluedPath(`/e/${id}/results`), null);
    assert.equal(recoverGluedPath(`/en/e/${"a".repeat(32)}/edit)`), `/en/e/${"a".repeat(32)}/edit`);
    assert.equal(recoverGluedPath(`/e/${"a".repeat(33)})`), null);
  });

  it("leaves real public paths unchanged", () => {
    // Arrange
    const paths = [
      "/",
      "/create",
      "/demo",
      "/hikaku",
      "/en",
      "/en/create",
      "/en/demo",
      "/llms.txt",
      "/blog/feed.xml",
      "/en/blog/feed.xml",
      "/robots.txt",
      "/sitemap.xml",
      "/jisa/tokyo-new-york",
      "/en/time-difference/tokyo-new-york",
      "/jisa/keisan",
      "/en/meeting-planner",
      "/hikaku/doodle",
      "/blog/2026-10-22-hello",
      "/e/abc-def_01",
      "/e/abc_def/results",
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
    assert.equal(recoverGluedPath("/hikaku/not-a-real-tool)"), null);
    assert.equal(recoverGluedPath("/create-extra)"), null);
    assert.equal(recoverGluedPath("/e/abc/unknown)"), null);
    assert.equal(recoverGluedPath("/blog/not-a-post)"), null);
    assert.equal(recoverGluedPath("/blog/2099-01-01-not-published)"), null);
    assert.equal(recoverGluedPath("/en/blog/2026-11-01-coal-mochi)"), null);
  });

  it("recovers a published diary post and a dotted file when the junk comes after the extension", () => {
    // Arrange / Act / Assert
    assert.equal(recoverGluedPath("/blog/2026-10-22-hello)"), "/blog/2026-10-22-hello");
    assert.equal(
      recoverGluedPath("/en/blog/2026-11-01-giant-kites。"),
      "/en/blog/2026-11-01-giant-kites",
    );
    assert.equal(recoverGluedPath("/blog/2026-11-01-coal-mochi)"), "/blog/2026-11-01-coal-mochi");
    assert.equal(recoverGluedPath("/llms.txt)"), "/llms.txt");
    assert.equal(recoverGluedPath("/blog/feed.xml)"), "/blog/feed.xml");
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
    const create = gluedPathRedirectUrl(new URL("https://autoki.app/create)?ref=chatgpt"));

    // Assert
    assert.equal(home?.href, "https://autoki.app/?ref=chatgpt&utm_source=chatgpt");
    assert.equal(home?.origin, "https://autoki.app");
    assert.equal(create?.href, "https://autoki.app/create?ref=chatgpt");
    assert.equal(create?.origin, incoming.origin);
  });

  it("does not redirect a clean URL or an off-site trick", () => {
    // Arrange
    const clean = new URL("https://autoki.app/create?template=bonenkai");
    const tricks = [
      "https://autoki.app//evil.com)",
      "https://autoki.app/\\evil.com)",
      "https://autoki.app/@evil.com)",
      "https://autoki.app/create/../../evil.com)",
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
    const incoming = new URL("https://www.autoki.app/hikaku)?utm=chatgpt");

    // Act
    const cleaned = gluedPathRedirectUrl(incoming);
    const canonical = canonicalRedirectUrl("www.autoki.app", cleaned ?? incoming, {
      vercelEnv: "production",
    });

    // Assert
    assert.equal(cleaned?.href, "https://www.autoki.app/hikaku?utm=chatgpt");
    assert.equal(canonical?.href, "https://autoki.app/hikaku?utm=chatgpt");
  });
});

describe("proxy glued paths", () => {
  it("308s glued public paths and leaves /api and a real page alone", () => {
    // Arrange
    const glued = new NextRequest(new URL(`https://autoki.app${GLUED_HOME_ENCODED}?ref=chatgpt`));
    const create = new NextRequest(new URL("https://autoki.app/create)"));
    const demo = new NextRequest(new URL("https://autoki.app/demo。"));
    const hikaku = new NextRequest(new URL("https://autoki.app/hikaku)"));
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
    assert.equal(createResponse.headers.get("location"), "https://autoki.app/create");
    assert.equal(demoResponse.status, 308);
    assert.equal(demoResponse.headers.get("location"), "https://autoki.app/demo");
    assert.equal(hikakuResponse.status, 308);
    assert.equal(hikakuResponse.headers.get("location"), "https://autoki.app/hikaku");
    assert.equal(homeResponse.status, 200);
    assert.equal(homeResponse.headers.get("location"), null);
    assert.equal(apiResponse.status, 200);
    assert.equal(apiResponse.headers.get("location"), null);
  });

  it("sends an arrival at / to the saved language and leaves /create in Japanese", () => {
    // Arrange — the switcher stored ko. Opening the site root is an arrival. /create is not.
    const headers = {
      host: "autoki.app",
      "accept-language": "ja-JP,ja;q=0.9",
      cookie: "NEXT_LOCALE=ko",
      "sec-fetch-dest": "document",
      "sec-fetch-site": "none",
    };
    const home = new NextRequest("https://autoki.app/?internal=1", { headers });
    const create = new NextRequest("https://autoki.app/create?internal=1", { headers });
    const inAppHome = new NextRequest("https://autoki.app/", {
      headers: { ...headers, "sec-fetch-site": "same-origin" },
    });

    // Act
    const homeResponse = proxy(home);
    const createResponse = proxy(create);
    const inAppResponse = proxy(inAppHome);

    // Assert — 12/4 was /create becoming /ko/create. Only a fresh / follows the cookie.
    assert.equal(homeResponse.status, 307);
    assert.equal(homeResponse.headers.get("location"), "https://autoki.app/ko?internal=1");
    assert.equal(createResponse.status, 200);
    assert.equal(createResponse.headers.get("location"), null);
    assert.equal(inAppResponse.status, 200);
    assert.equal(inAppResponse.headers.get("location"), null);
  });

  it("rewrites Japanese /create on localhost without a redirect", () => {
    // Arrange — Playwright opens the E2E server as localhost.
    const request = new NextRequest("http://localhost:43123/create?internal=1", {
      headers: {
        host: "localhost:43123",
        "accept-language": "ja",
      },
    });

    // Act
    const response = proxy(request);

    // Assert
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("location"), null);
    assert.equal(
      response.headers.get("x-middleware-rewrite"),
      "http://localhost:43123/ja/create?internal=1",
    );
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
  it("recovers /create when a broken percent leaves a literal %20", () => {
    // Arrange
    const pathname = "/create%20%";

    // Act
    const recovered = recoverGluedPath(pathname);
    const redirect = gluedPathRedirectUrl(new URL("https://autoki.app/create%20%"));

    // Assert
    assert.equal(recovered, "/create");
    assert.equal(redirect?.pathname, "/create");
    assert.equal(redirect?.origin, "https://autoki.app");
  });

  it("leaves a backslash, a dot segment, and junk glued onto /_next alone", () => {
    // Act / Assert
    assert.equal(recoverGluedPath("/create\\more"), null);
    assert.equal(recoverGluedPath("/http://evil"), null);
    assert.equal(recoverGluedPath("/foo/..)"), null);
    assert.equal(recoverGluedPath("/_next)"), null);
    assert.equal(recoverGluedPath("/create/"), null);
    assert.equal(recoverGluedPath("/create%ZZ"), null);
  });
});
