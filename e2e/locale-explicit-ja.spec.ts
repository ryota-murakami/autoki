import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/coverage";
import { EDIT_EVENT_ID } from "./fixtures/baseline";
import { expectLocaleSteady, installStayClock, workerOrigin } from "./locale-stay";

/**
 * A saved language from the switcher. The legacy localStorage key is still
 * written so an old browser value cannot move the URL on its own.
 *
 * @param page - Test page. `installStayClock` must already have run.
 * @param baseURL - This worker's origin. Cookies do not cross ports.
 */
async function storeKoreanLocale(page: Page, baseURL: string | undefined) {
  await page.context().addCookies([
    {
      name: "NEXT_LOCALE",
      value: "ko",
      url: workerOrigin(baseURL),
    },
  ]);
  await page.addInitScript(() => {
    localStorage.setItem("autoki-locale", "ko");
  });
}

test("keeps /create in Japanese for several seconds when Korean was saved", async ({ page, baseURL }) => {
  // Arrange — NEXT_LOCALE and the legacy autoki-locale value are both ko
  await installStayClock(page);
  await storeKoreanLocale(page, baseURL);

  // Act
  await page.goto("/create?internal=1");

  // Assert — the address and the copy stay Japanese across 3s of page time
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
  await expectLocaleSteady(page, "/create", "ja", workerOrigin(baseURL));
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
});

test("opens / in the saved language and leaves /create in Japanese", async ({ page, baseURL }) => {
  // Arrange
  await installStayClock(page);
  await storeKoreanLocale(page, baseURL);

  // Act — a fresh arrival at the root honors the switcher cookie
  await page.goto("/?internal=1");

  // Assert — /ko does not move again, then an unprefixed page stays Japanese
  const origin = workerOrigin(baseURL);
  await expectLocaleSteady(page, "/ko", "ko", origin);
  await page.goto("/create?internal=1");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
  await expectLocaleSteady(page, "/create", "ja", origin);
});

test("opens the Japanese edit URL in saved Korean, and a typed /create stays Japanese", async ({
  page,
  baseURL,
}) => {
  // Arrange — NEXT_LOCALE is ko. The bookmark is the unprefixed edit URL.
  await installStayClock(page);
  await storeKoreanLocale(page, baseURL);

  // Act
  await page.goto(`/e/${EDIT_EVENT_ID}/edit?internal=1`);

  // Assert — the event follows the cookie. /create still does not.
  const origin = workerOrigin(baseURL);
  await expectLocaleSteady(page, `/ko/e/${EDIT_EVENT_ID}/edit`, "ko", origin);
  await page.goto("/create?internal=1");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
  await expectLocaleSteady(page, "/create", "ja", origin);
});

test("stays on /ko/e after 한국어 is clicked on a Japanese event", async ({ page, baseURL }) => {
  // Arrange — the saved choice is Japanese, so the Korean URL would otherwise hop back
  await installStayClock(page);
  const origin = workerOrigin(baseURL);
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: "ja", url: origin }]);
  await page.goto(`/e/${EDIT_EVENT_ID}?internal=1`);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");

  // Act
  await page.getByRole("navigation", { name: "言語" }).getByRole("link", { name: "한국어" }).click();

  // Assert — the click writes ko, and a reload is not sent back to Japanese
  await expect(page).toHaveURL((url) => url.pathname === `/ko/e/${EDIT_EVENT_ID}`);
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  const cookies = await page.context().cookies();
  expect(cookies.some((cookie) => cookie.name === "NEXT_LOCALE" && cookie.value === "ko")).toBe(true);
  await page.reload();
  await expectLocaleSteady(page, `/ko/e/${EDIT_EVENT_ID}`, "ko", origin);
});

test("still opens /ko/create when 한국어 is clicked, and Back returns to Japanese", async ({
  page,
  baseURL,
}) => {
  // Arrange
  await installStayClock(page);
  await page.goto("/create?internal=1");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");

  // Act
  await page.getByRole("navigation", { name: "言語" }).getByRole("link", { name: "한국어" }).click();

  // Assert — an intentional switch is kept
  await expect(page).toHaveURL((url) => url.pathname === "/ko/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await expect(page.getByText("만드는 방법", { exact: true })).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.some((cookie) => cookie.name === "NEXT_LOCALE" && cookie.value === "ko")).toBe(true);

  // Act — Back, then forward, then reload. The URL language wins.
  await page.goBack();
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await page.goForward();
  await expect(page).toHaveURL((url) => url.pathname === "/ko/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await page.reload();
  await expectLocaleSteady(page, "/ko/create", "ko", workerOrigin(baseURL));
});

test("still opens /ko/create on a direct visit after /create", async ({ page, baseURL }) => {
  // Arrange
  await installStayClock(page);
  await storeKoreanLocale(page, baseURL);
  await page.goto("/create?internal=1");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");

  // Act
  await page.goto("/ko/create?internal=1");

  // Assert
  await expectLocaleSteady(page, "/ko/create", "ko", workerOrigin(baseURL));
});
