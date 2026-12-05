import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { defineRouting } from "next-intl/routing";
import { homeEntryAction } from "@/lib/i18n/locale-decision";

/**
 * What next-intl 4.16 does when locale detection and the locale cookie are on.
 *
 * `localePrefix: 'as-needed'` is the public URL shape. Turning detection on
 * redirects every unprefixed path, not only an arrival at `/`. The cookie
 * flag also writes `NEXT_LOCALE` when a prefixed page is opened. Those two
 * behaviors are why {@link homeEntryAction} stays.
 */
const detecting = createMiddleware(
  defineRouting({
    locales: ["ja", "en", "ko"],
    defaultLocale: "ja",
    localePrefix: "as-needed",
    localeDetection: true,
    localeCookie: { name: "NEXT_LOCALE", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 },
    alternateLinks: false,
  }),
);

function call(pathname: string, headers: Record<string, string>) {
  return detecting(
    new NextRequest(new URL(pathname, "https://autoki.app"), { headers }),
  );
}

function pathOf(response: Response): string {
  const location = response.headers.get("location");
  return location ? new URL(location).pathname : "";
}

describe("next-intl localeDetection and localeCookie", () => {
  it("redirects /create to /ko/create when the cookie is ko", () => {
    // Arrange
    const headers = { cookie: "NEXT_LOCALE=ko", "sec-fetch-dest": "document", "sec-fetch-site": "none" };

    // Act
    const response = call("/create", headers);
    const ours = homeEntryAction({
      pathname: "/create",
      acceptLanguage: null,
      cookieHeader: headers.cookie,
      userAgent: null,
      secFetchDest: "document",
      secFetchSite: "none",
    });

    // Assert — detection moves the shared Japanese URL. The arrival rule does not.
    assert.equal(response.status, 307);
    assert.equal(pathOf(response), "/ko/create");
    assert.deepEqual(ours, { type: "stay" });
  });

  it("sends an unsupported top language to /en without reading a lower tag", () => {
    // Arrange — French is first. German has no English tag at all.
    const acceptLanguage = "fr-FR,fr;q=0.9,en;q=0.8";
    const arrival = {
      pathname: "/",
      cookieHeader: null,
      userAgent: null,
      secFetchDest: "document",
      secFetchSite: "none",
    } as const;

    // Act
    const response = call("/", {
      "accept-language": acceptLanguage,
      "sec-fetch-dest": "document",
      "sec-fetch-site": "none",
    });
    const ours = homeEntryAction({ ...arrival, acceptLanguage });
    const german = homeEntryAction({ ...arrival, acceptLanguage: "de" });

    // Assert — both finish on /en. Ours does it because the top tag is not ja, en, or ko.
    assert.equal(response.status, 307);
    assert.equal(pathOf(response), "/en");
    assert.deepEqual(ours, { type: "redirect", pathname: "/en" });
    assert.deepEqual(german, { type: "redirect", pathname: "/en" });
  });

  it("keeps a high-q English tag behind * and redirects Googlebot off /", () => {
    // Arrange / Act
    const star = call("/", {
      "accept-language": "en;q=0.9, *;q=0.1",
      "sec-fetch-dest": "document",
      "sec-fetch-site": "none",
    });
    const bot = call("/", {
      "accept-language": "en",
      "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "sec-fetch-dest": "document",
    });
    const ours = homeEntryAction({
      pathname: "/",
      acceptLanguage: "en;q=0.9, *;q=0.1",
      cookieHeader: null,
      userAgent: "Mozilla/5.0",
      secFetchDest: "document",
      secFetchSite: "none",
    });
    const googlebot = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
    const botInput = {
      pathname: "/",
      acceptLanguage: "en",
      cookieHeader: null,
      userAgent: googlebot,
      secFetchDest: "document",
      secFetchSite: "none",
    };

    // Assert — `*` wins inside next-intl even at q=0.1, and a crawler is redirected.
    // Our arrival rule still leaves Googlebot on `/`, with or without a language.
    assert.equal(star.status, 200);
    assert.equal(bot.status, 307);
    assert.equal(pathOf(bot), "/en");
    assert.deepEqual(ours, { type: "redirect", pathname: "/en" });
    assert.deepEqual(homeEntryAction(botInput), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...botInput, acceptLanguage: "fr" }), { type: "stay" });
    assert.deepEqual(homeEntryAction({ ...botInput, acceptLanguage: null }), { type: "stay" });
  });

  it("redirects an in-app request for / and writes NEXT_LOCALE when /ko is opened", () => {
    // Arrange / Act
    const inApp = call("/", {
      cookie: "NEXT_LOCALE=ko",
      "sec-fetch-dest": "document",
      "sec-fetch-site": "same-origin",
    });
    const opened = call("/ko", {
      "accept-language": "ja-JP,ja;q=0.9",
      "sec-fetch-dest": "document",
      "sec-fetch-site": "none",
    });
    const setCookie = opened.headers.get("set-cookie") ?? "";

    // Assert — same-origin is still a redirect, and opening /ko stores the cookie.
    assert.equal(inApp.status, 307);
    assert.equal(pathOf(inApp), "/ko");
    assert.match(setCookie, /NEXT_LOCALE=ko/);
  });
});
