import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  eventLocaleAction,
  homeEntryAction,
  isSearchCrawler,
  isSiteArrival,
  localeFromCookieHeader,
  LOCALE_COOKIE_MAX_AGE_SECONDS,
  preferredSupportedLocale,
  rememberLocaleCookie,
  skipIntlRewrite,
} from "@/lib/i18n/locale-decision";

const arrival = {
  secFetchDest: "document",
  secFetchSite: "none",
} as const;

describe("home language decision", () => {
  it("follows the first Accept-Language on a fresh visit to /", () => {
    // Arrange
    const korean = {
      pathname: "/",
      acceptLanguage: "ko-KR,ko;q=0.9,en;q=0.8",
      cookieHeader: null,
      userAgent: "Mozilla/5.0",
      ...arrival,
    };
    const english = { ...korean, acceptLanguage: "en-US,en;q=0.9" };
    const japanese = { ...korean, acceptLanguage: "ja-JP,ja;q=0.9" };
    const french = { ...korean, acceptLanguage: "fr-FR,fr;q=0.9,en;q=0.8" };
    const chinese = { ...korean, acceptLanguage: "zh-CN,zh;q=0.9" };

    // Act / Assert
    assert.deepEqual(homeEntryAction(korean), { type: "redirect", pathname: "/ko" });
    assert.deepEqual(homeEntryAction(english), { type: "redirect", pathname: "/en" });
    assert.deepEqual(homeEntryAction(japanese), { type: "stay" });
    assert.deepEqual(homeEntryAction(french), { type: "redirect", pathname: "/en" });
    assert.deepEqual(homeEntryAction(chinese), { type: "redirect", pathname: "/en" });
    // French is first, so the lower-q English tag is not what selected /en.
    assert.equal(preferredSupportedLocale("fr-FR,fr;q=0.9,en;q=0.8"), null);
    assert.equal(preferredSupportedLocale("en;q=0.2, ko-KR;q=0.9"), "ko");
    assert.equal(preferredSupportedLocale("fr;q=0.4, en;q=0.9"), "en");
    assert.equal(preferredSupportedLocale(null), null);
    assert.equal(preferredSupportedLocale(""), null);
    assert.equal(preferredSupportedLocale("*"), null);
    assert.equal(preferredSupportedLocale("*,en;q=0.5"), null);
    assert.equal(preferredSupportedLocale("en;q=0.1, *;q=1"), null);
    assert.equal(preferredSupportedLocale("en;q=0.9, *;q=0.1"), "en");
    assert.deepEqual(
      homeEntryAction({ ...korean, acceptLanguage: "*,en;q=0.5" }),
      { type: "stay" },
    );
    assert.equal(preferredSupportedLocale(";q=1"), null);
    assert.equal(preferredSupportedLocale("q=abc, en;q=not-a-number"), null);
    assert.equal(preferredSupportedLocale("en;q=0.5, ko;q=0.5"), "en");
    assert.equal(preferredSupportedLocale("en;q=."), "en");
    assert.equal(preferredSupportedLocale("-"), null);
    assert.equal(preferredSupportedLocale(",,,en"), "en");
  });

  it("falls back to English when the top language is not ja, en, or ko", () => {
    // Arrange
    const home = {
      pathname: "/",
      acceptLanguage: "de-DE,de;q=0.9",
      cookieHeader: null,
      userAgent: "Mozilla/5.0",
      ...arrival,
    };
    const googlebot = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

    // Act / Assert — de, es, fr, and zh-CN land on /en. No header, *, and a crawler stay.
    assert.deepEqual(homeEntryAction(home), { type: "redirect", pathname: "/en" });
    assert.equal(preferredSupportedLocale("de-DE,de;q=0.9,en;q=0.8"), null);
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "es" }), { type: "redirect", pathname: "/en" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "zh-CN" }), { type: "redirect", pathname: "/en" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: null }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "q=abc, en;q=not-a-number" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "fr", userAgent: googlebot }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: null, userAgent: googlebot }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "de", cookieHeader: "NEXT_LOCALE=ja" }), {
      type: "stay",
    });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "de", cookieHeader: "NEXT_LOCALE=ko" }), {
      type: "redirect",
      pathname: "/ko",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/create", acceptLanguage: "fr" }), { type: "stay" });
  });

  it("lets the switcher cookie beat Accept-Language, and only on /", () => {
    // Arrange
    const home = {
      pathname: "/",
      acceptLanguage: "ja-JP",
      cookieHeader: "theme=dark; NEXT_LOCALE=en",
      userAgent: "Mozilla/5.0",
      ...arrival,
    };

    // Act / Assert
    assert.deepEqual(homeEntryAction(home), { type: "redirect", pathname: "/en" });
    assert.deepEqual(homeEntryAction({ ...home, cookieHeader: "NEXT_LOCALE=ja", acceptLanguage: "ko" }), {
      type: "stay",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/create" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/e/abc" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/ko/create" }), { type: "stay" });
    assert.equal(localeFromCookieHeader(null), null);
    assert.equal(localeFromCookieHeader("NEXT_LOCALE=fr"), null);
    assert.equal(localeFromCookieHeader("NEXT_LOCALE=kooo"), null);
    assert.equal(localeFromCookieHeader("NEXT_LOCALE=ko"), "ko");
    assert.equal(localeFromCookieHeader("NEXT_LOCALE=ja"), "ja");
  });

  it("does not rewrite an in-app click or a search crawler", () => {
    // Arrange
    const savedKorean = {
      pathname: "/",
      acceptLanguage: "ko",
      cookieHeader: "NEXT_LOCALE=ko",
      userAgent: "Mozilla/5.0",
      secFetchDest: "document",
      secFetchSite: "same-origin",
    };

    // Act / Assert
    assert.deepEqual(homeEntryAction(savedKorean), { type: "stay" });
    assert.deepEqual(
      homeEntryAction({ ...savedKorean, secFetchSite: "same-site", secFetchDest: null }),
      { type: "stay" },
    );
    assert.deepEqual(
      homeEntryAction({
        ...savedKorean,
        secFetchSite: "none",
        userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      }),
      { type: "stay" },
    );
    assert.equal(isSearchCrawler(null), false);
    assert.equal(isSearchCrawler("Mozilla/5.0 HeadlessChrome Playwright"), false);
    assert.equal(isSiteArrival({ secFetchDest: "empty", secFetchSite: "none" }), false);
    assert.equal(isSiteArrival({ secFetchDest: null, secFetchSite: "cross-site" }), true);
    assert.equal(isSiteArrival({ secFetchDest: "document", secFetchSite: null }), true);
  });

  it("writes a year-long NEXT_LOCALE cookie and skips files the rewrite must not touch", () => {
    // Arrange / Act
    const cookie = rememberLocaleCookie("ko");

    // Assert
    assert.equal(cookie.includes("NEXT_LOCALE=ko"), true);
    assert.equal(cookie.includes(`Max-Age=${LOCALE_COOKIE_MAX_AGE_SECONDS}`), true);
    assert.equal(cookie.includes("SameSite=Lax"), true);
    assert.equal(skipIntlRewrite("/api"), true);
    assert.equal(skipIntlRewrite("/api/events"), true);
    assert.equal(skipIntlRewrite("/_next/static/chunk.js"), true);
    assert.equal(skipIntlRewrite("/_vercel/insights"), true);
    assert.equal(skipIntlRewrite("/sitemap.xml"), true);
    assert.equal(skipIntlRewrite("/blog/feed.xml"), true);
    assert.equal(skipIntlRewrite("/llms.txt"), true);
    assert.equal(skipIntlRewrite("/e/abc/opengraph-image-1qystc"), true);
    assert.equal(skipIntlRewrite("/en/e/abc/twitter-image"), true);
    assert.equal(skipIntlRewrite("/apple-icon"), true);
    assert.equal(skipIntlRewrite("/apple-icon/more"), true);
    assert.equal(skipIntlRewrite("/create"), false);
    assert.equal(skipIntlRewrite("/"), false);
  });
});

const documentGet = {
  method: "GET",
  secFetchDest: "document",
  secFetchSite: "none",
  purpose: null,
  secPurpose: null,
} as const;

describe("saved language on event pages", () => {
  it("307s a saved Korean event URL to Japanese and keeps each tail", () => {
    // Arrange — the repeater's bookmark is /ko, and the switcher cookie is ja
    const results = eventLocaleAction({
      ...documentGet,
      pathname: "/ko/e/ZfdO1XKZob/results",
      cookieHeader: "NEXT_LOCALE=ja",
    });
    const share = eventLocaleAction({
      ...documentGet,
      pathname: "/ko/e/ZfdO1XKZob",
      cookieHeader: "theme=dark; NEXT_LOCALE=ja",
    });
    const created = eventLocaleAction({
      ...documentGet,
      pathname: "/en/e/ZfdO1XKZob/created/",
      cookieHeader: "NEXT_LOCALE=ja",
    });
    const edit = eventLocaleAction({
      ...documentGet,
      pathname: "/e/ZfdO1XKZob/edit?key=secret#grid",
      cookieHeader: "NEXT_LOCALE=ko",
    });

    // Assert — ja has no prefix. The second hop of each target stays.
    assert.deepEqual(results, { type: "redirect", pathname: "/e/ZfdO1XKZob/results" });
    assert.deepEqual(share, { type: "redirect", pathname: "/e/ZfdO1XKZob" });
    assert.deepEqual(created, { type: "redirect", pathname: "/e/ZfdO1XKZob/created" });
    assert.deepEqual(edit, { type: "redirect", pathname: "/ko/e/ZfdO1XKZob/edit" });
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/e/ZfdO1XKZob/results", cookieHeader: "NEXT_LOCALE=ja" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/ko/e/ZfdO1XKZob/edit", cookieHeader: "NEXT_LOCALE=ko" }),
      { type: "stay" },
    );
  });

  it("sends an unprefixed event to en or ko, and a prefixed one across those two", () => {
    // Act / Assert
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/e/abc", cookieHeader: "NEXT_LOCALE=en" }),
      { type: "redirect", pathname: "/en/e/abc" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/e/abc/results", cookieHeader: "NEXT_LOCALE=ko" }),
      { type: "redirect", pathname: "/ko/e/abc/results" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/ko/e/abc/edit", cookieHeader: "NEXT_LOCALE=en" }),
      { type: "redirect", pathname: "/en/e/abc/edit" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/en/e/abc", cookieHeader: "NEXT_LOCALE=ko" }),
      { type: "redirect", pathname: "/ko/e/abc" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/ja/e/abc/results", cookieHeader: "NEXT_LOCALE=en" }),
      { type: "redirect", pathname: "/en/e/abc/results" },
    );
    assert.deepEqual(
      eventLocaleAction({
        ...documentGet,
        pathname: "ko/e/abc",
        cookieHeader: "NEXT_LOCALE=ja",
        method: "HEAD",
      }),
      { type: "redirect", pathname: "/e/abc" },
    );
  });

  it("stays when the cookie is absent, matches, or the page is not an event", () => {
    // Act / Assert — crawlers and first visits have no NEXT_LOCALE
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/ko/e/abc", cookieHeader: null }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/ko/e/abc/results", cookieHeader: "NEXT_LOCALE=ko" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/en/e/abc/created", cookieHeader: "NEXT_LOCALE=en" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/e/abc", cookieHeader: "NEXT_LOCALE=ja" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/ko/e/abc", cookieHeader: "NEXT_LOCALE=fr" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/create", cookieHeader: "NEXT_LOCALE=ko" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/ko/create", cookieHeader: "NEXT_LOCALE=ja" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/blog/2026-10-22-hello", cookieHeader: "NEXT_LOCALE=en" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/jisa/tokyo-seoul", cookieHeader: "NEXT_LOCALE=ko" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/", cookieHeader: "NEXT_LOCALE=ko" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/ja", cookieHeader: "NEXT_LOCALE=en" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "", cookieHeader: "NEXT_LOCALE=ko" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...documentGet, pathname: "/ja/e/abc", cookieHeader: "NEXT_LOCALE=ja" }),
      { type: "stay" },
    );
    // The form POST is not a navigation.
    assert.deepEqual(
      eventLocaleAction({
        ...documentGet,
        pathname: "/ko/e/abc/created",
        cookieHeader: "NEXT_LOCALE=ja",
        method: "POST",
      }),
      { type: "stay" },
    );
  });

  it("does not move an in-app click or a prefetch, and curl with no fetch metadata does move", () => {
    // Arrange — Next strips `rsc` before the proxy, so Sec-Fetch is the signal
    const savedJapanese = {
      ...documentGet,
      pathname: "/ko/e/abc",
      cookieHeader: "NEXT_LOCALE=ja",
    };

    // Act / Assert
    assert.deepEqual(
      eventLocaleAction({ ...savedJapanese, secFetchDest: "empty", secFetchSite: "same-origin" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...savedJapanese, secFetchSite: "same-origin" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...savedJapanese, secFetchSite: "same-site" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...savedJapanese, purpose: "prefetch" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...savedJapanese, purpose: "navigate", secPurpose: "prefetch" }),
      { type: "stay" },
    );
    assert.deepEqual(
      eventLocaleAction({
        ...savedJapanese,
        secFetchDest: null,
        secFetchSite: null,
        purpose: null,
      }),
      { type: "redirect", pathname: "/e/abc" },
    );
    assert.deepEqual(
      eventLocaleAction({ ...savedJapanese, secFetchSite: "cross-site" }),
      { type: "redirect", pathname: "/e/abc" },
    );
  });
});
