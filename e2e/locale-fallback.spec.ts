import { expect, test } from "./fixtures/coverage";
import { expectLocaleSteady, installStayClock, workerOrigin } from "./locale-stay";

/**
 * English fallback for a top Accept-Language that is not ja, en, or ko.
 *
 * The stay matrix covers fr and zh on every public path. These tests name
 * the owner rule: fr, zh-CN, and de land on /en; ja, en, and ko stay
 * themselves; a missing header does not redirect; a saved switcher choice
 * wins; /create never moves.
 */

const arrivals = [
  { id: "fr", locale: "fr-FR", header: "fr", home: "/en", lang: "en" },
  { id: "zh-CN", locale: "zh-CN", header: "zh-CN", home: "/en", lang: "en" },
  { id: "de", locale: "de-DE", header: "de", home: "/en", lang: "en" },
  { id: "ja", locale: "ja-JP", header: "ja", home: "/", lang: "ja" },
  { id: "en", locale: "en-US", header: "en", home: "/en", lang: "en" },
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
    await expectLocaleSteady(page, "/", "ja", workerOrigin(baseURL));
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
    expect(await response.text()).toContain('lang="ja"');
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
    await expectLocaleSteady(page, "/", "ja", origin);
  });

  test("a saved Korean choice opens /ko, and /create stays Japanese", async ({ page, baseURL }) => {
    // Arrange
    await installStayClock(page);
    const origin = workerOrigin(baseURL);
    await page.context().addCookies([{ name: "NEXT_LOCALE", value: "ko", url: origin }]);

    // Act
    await page.goto("/?internal=1");

    // Assert — the cookie wins at /, and a typed /create is still Japanese
    await expectLocaleSteady(page, "/ko", "ko", origin);
    await page.goto("/create?internal=1");
    await expectLocaleSteady(page, "/create", "ja", origin);
  });
});

test.describe("French browser on an explicit Japanese URL", () => {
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
    await expectLocaleSteady(page, "/create", "ja", workerOrigin(baseURL));
  });
});
