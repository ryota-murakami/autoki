import { expect, test } from "./fixtures/coverage";
import { expectLocaleSteady, installStayClock, workerOrigin } from "./locale-stay";

/**
 * English fallback for a top Accept-Language that is not ja, en, or ko.
 *
 * The stay matrix covers fr and zh on every public path. These tests name
 * the owner rule: fr, zh-CN, and de stay on English; ja goes to /ja;
 * a missing header does not redirect; a saved switcher choice wins;
 * saved ko does not move /create.
 */

const arrivals = [
  { id: "fr", locale: "fr-FR", header: "fr", home: "/", lang: "en" },
  { id: "zh-CN", locale: "zh-CN", header: "zh-CN", home: "/", lang: "en" },
  { id: "de", locale: "de-DE", header: "de", home: "/", lang: "en" },
  { id: "ja", locale: "ja-JP", header: "ja", home: "/ja", lang: "ja" },
  { id: "en", locale: "en-US", header: "en", home: "/", lang: "en" },
  { id: "ko", locale: "ko-KR", header: "ko", home: "/ko", lang: "ko" },
] as const;

for (const arrival of arrivals) {
  test.describe(`top Accept-Language ${arrival.id}`, () => {
    test.use({
      locale: arrival.locale,
      extraHTTPHeaders: { "Accept-Language": arrival.header },
    });

    test(`opens ${arrival.home} and stays there for 3 seconds`, async ({ page, baseURL }) => {
      // Arrange
      await installStayClock(page);

      // Act
      await page.goto("/?internal=1");

      // Assert — the automatic redirect does not write NEXT_LOCALE
      await expectLocaleSteady(page, arrival.home, arrival.lang, workerOrigin(baseURL));
      const cookies = await page.context().cookies();
      expect(cookies.some((cookie) => cookie.name === "NEXT_LOCALE")).toBe(false);
    });
  });
}

test.describe("no Accept-Language header", () => {
  test("stays on / when the document request omits the header", async ({ page, baseURL }) => {
    // Arrange — Playwright's locale would send ja. Drop the header on the navigation.
    await installStayClock(page);
    await page.route("**/*", async (route) => {
      const headers = route.request().headers();
      if (route.request().isNavigationRequest()) delete headers["accept-language"];
      await route.continue({ headers });
    });

    // Act
    await page.goto("/?internal=1");

    // Assert
    await expectLocaleSteady(page, "/", "en", workerOrigin(baseURL));
  });

  test("Googlebot with Accept-Language fr is not redirected", async ({ request }) => {
    // Act
    const response = await request.get("/?internal=1", {
      headers: {
        "Accept-Language": "fr",
        "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      },
      maxRedirects: 0,
    });

    // Assert
    expect(response.status()).toBe(200);
    expect(response.headers().location).toBeUndefined();
    expect(await response.text()).toContain('lang="en"');
  });
});

test.describe("saved language beats the browser", () => {
  test.use({
    locale: "fr-FR",
    extraHTTPHeaders: { "Accept-Language": "fr" },
  });

  test("a saved Japanese choice keeps / in Japanese", async ({ page, baseURL }) => {
    // Arrange
    await installStayClock(page);
    const origin = workerOrigin(baseURL);
    await page.context().addCookies([{ name: "NEXT_LOCALE", value: "ja", url: origin }]);

    // Act
    await page.goto("/?internal=1");

    // Assert
    await expectLocaleSteady(page, "/ja", "ja", origin);
  });

  test("a saved Korean choice opens /ko, and /create stays English", async ({ page, baseURL }) => {
    // Arrange
    await installStayClock(page);
    const origin = workerOrigin(baseURL);
    await page.context().addCookies([{ name: "NEXT_LOCALE", value: "ko", url: origin }]);

    // Act
    await page.goto("/?internal=1");

    // Assert — the cookie wins at /. Saved ko does not move /create to /ko.
    await expectLocaleSteady(page, "/ko", "ko", origin);
    await page.goto("/create?internal=1");
    await expectLocaleSteady(page, "/create", "en", origin);
  });
});

test.describe("old shared links", () => {
  test.use({
    locale: "ja-JP",
    extraHTTPHeaders: { "Accept-Language": "ja" },
  });

  test("a Japanese browser opening /create and /e lands on Japanese", async ({ page, baseURL }) => {
    // Arrange
    await installStayClock(page);
    const origin = workerOrigin(baseURL);

    // Act
    await page.goto("/create?internal=1");

    // Assert
    await expectLocaleSteady(page, "/ja/create", "ja", origin);
    await page.goto("/e/abc?internal=1");
    await expect(page).toHaveURL((url) => url.pathname === "/ja/e/abc");
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  });
});

test.describe("French browser on /create", () => {
  test.use({
    locale: "fr-FR",
    extraHTTPHeaders: { "Accept-Language": "fr" },
  });

  test("opening /create does not go to /en/create or /ko/create", async ({ page, baseURL }) => {
    // Arrange
    await installStayClock(page);

    // Act
    await page.goto("/create?internal=1");

    // Assert
    await expectLocaleSteady(page, "/create", "en", workerOrigin(baseURL));
  });
});
