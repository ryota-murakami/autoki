import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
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
    assert.deepEqual(homeEntryAction(english), { type: "stay" });
    assert.deepEqual(homeEntryAction(japanese), { type: "redirect", pathname: "/ja" });
    assert.deepEqual(homeEntryAction(french), { type: "stay" });
    assert.deepEqual(homeEntryAction(chinese), { type: "stay" });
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

    // Act / Assert — de, es, fr, and zh-CN stay on English. No header, *, and a crawler stay.
    assert.deepEqual(homeEntryAction(home), { type: "stay" });
    assert.equal(preferredSupportedLocale("de-DE,de;q=0.9,en;q=0.8"), null);
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "es" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "zh-CN" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: null }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "q=abc, en;q=not-a-number" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "fr", userAgent: googlebot }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: null, userAgent: googlebot }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "ja", userAgent: googlebot }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "de", cookieHeader: "NEXT_LOCALE=ja" }), {
      type: "redirect",
      pathname: "/ja",
    });
    assert.deepEqual(homeEntryAction({ ...home, acceptLanguage: "de", cookieHeader: "NEXT_LOCALE=ko" }), {
      type: "redirect",
      pathname: "/ko",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/create", acceptLanguage: "fr" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/create", acceptLanguage: "ja" }), {
      type: "redirect",
      pathname: "/ja/create",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/e/abc", acceptLanguage: "ja" }), {
      type: "redirect",
      pathname: "/ja/e/abc",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/create", acceptLanguage: "ko" }), {
      type: "redirect",
      pathname: "/ko/create",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/blog", acceptLanguage: "ko" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/jisa", acceptLanguage: "fr" }), {
      type: "redirect",
      pathname: "/ja/jisa",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/jisa", acceptLanguage: "fr", userAgent: googlebot }), {
      type: "redirect",
      pathname: "/ja/jisa",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/hikaku/chouseisan", acceptLanguage: "en" }), {
      type: "redirect",
      pathname: "/ja/hikaku/chouseisan",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/tsukaikata", acceptLanguage: null }), {
      type: "redirect",
      pathname: "/ja/tsukaikata",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/blog/2026-10-29-leak-fatigue", acceptLanguage: "fr" }), {
      type: "redirect",
      pathname: "/ja/blog/2026-10-29-leak-fatigue",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/blog/2026-10-22-hello", acceptLanguage: "fr" }), {
      type: "stay",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/blog/2026-10-22-hello", acceptLanguage: "ja" }), {
      type: "redirect",
      pathname: "/ja/blog/2026-10-22-hello",
    });
    assert.deepEqual(
      homeEntryAction({ ...home, pathname: "/blog/2026-10-29-festival-tickets", acceptLanguage: "ja" }),
      { type: "stay" },
    );
    assert.deepEqual(
      homeEntryAction({ ...home, pathname: "/en/blog/2026-10-29-festival-tickets", acceptLanguage: "ja" }),
      { type: "redirect", pathname: "/blog/2026-10-29-festival-tickets" },
    );
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/blog/not-a-real-post", acceptLanguage: "ja" }), {
      type: "redirect",
      pathname: "/ja/blog/not-a-real-post",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/sitemap.xml", acceptLanguage: "ja" }), {
      type: "stay",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/api/analytics", acceptLanguage: "ja" }), {
      type: "stay",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/blog/feed.xml", acceptLanguage: "ja" }), {
      type: "redirect",
      pathname: "/ja/blog/feed.xml",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/en/blog/feed.xml", acceptLanguage: "en" }), {
      type: "redirect",
      pathname: "/blog/feed.xml",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/ja/create", acceptLanguage: "en" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/en", acceptLanguage: "fr" }), {
      type: "redirect",
      pathname: "/",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/ja/", acceptLanguage: "en" }), {
      type: "redirect",
      pathname: "/ja",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/ko/", acceptLanguage: "ja" }), {
      type: "redirect",
      pathname: "/ko",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/en/blog", acceptLanguage: "ko" }), {
      type: "redirect",
      pathname: "/blog",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/en/create", acceptLanguage: "ko" }), {
      type: "redirect",
      pathname: "/ko/create",
    });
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
    assert.deepEqual(homeEntryAction(home), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, cookieHeader: "NEXT_LOCALE=ja", acceptLanguage: "ko" }), {
      type: "redirect",
      pathname: "/ja",
    });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/create" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/e/abc" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...home, pathname: "/ko/create" }), { type: "stay" });
    assert.deepEqual(
      homeEntryAction({ ...home, pathname: "/create", cookieHeader: "NEXT_LOCALE=ko", acceptLanguage: "ja" }),
      { type: "stay" },
    );
    assert.deepEqual(
      homeEntryAction({ ...home, pathname: "/en/create", cookieHeader: "NEXT_LOCALE=ko", acceptLanguage: "ja" }),
      { type: "redirect", pathname: "/create" },
    );
    assert.deepEqual(
      homeEntryAction({ ...home, pathname: "/create", cookieHeader: "NEXT_LOCALE=ja", acceptLanguage: "en" }),
      { type: "redirect", pathname: "/ja/create" },
    );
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
    assert.deepEqual(
      homeEntryAction({
        ...savedKorean,
        pathname: "/en/create",
        secFetchSite: "none",
        userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      }),
      { type: "redirect", pathname: "/create" },
    );
    assert.deepEqual(
      homeEntryAction({ ...savedKorean, pathname: "/en/demo" }),
      { type: "redirect", pathname: "/demo" },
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
    assert.equal(skipIntlRewrite("/ja/blog/feed.xml"), true);
    assert.equal(skipIntlRewrite("/llms.txt"), true);
    assert.equal(skipIntlRewrite("/ja/e/abc/opengraph-image-1qystc"), true);
    assert.equal(skipIntlRewrite("/e/abc/twitter-image"), true);
    assert.equal(skipIntlRewrite("/apple-icon"), true);
    assert.equal(skipIntlRewrite("/apple-icon/more"), true);
    assert.equal(skipIntlRewrite("/ja/create"), false);
    assert.equal(skipIntlRewrite("/"), false);
  });
});
