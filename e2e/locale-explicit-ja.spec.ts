import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/coverage";
import { e2ePort } from "./db/env";
import { EDIT_EVENT_ID } from "./fixtures/baseline";

/**
 * A saved language from the switcher. The legacy localStorage key is still
 * written so an old browser value cannot move the URL on its own.
 */
async function storeKoreanLocale(page: Page) {
  await page.context().addCookies([
    {
      name: "NEXT_LOCALE",
      value: "ko",
      url: `http://localhost:${e2ePort()}`,
    },
  ]);
  await page.addInitScript(() => {
    localStorage.setItem("autoki-locale", "ko");
  });
}

test("keeps /create in Japanese for several seconds when Korean was saved", async ({ page }) => {
  // Arrange — NEXT_LOCALE and the legacy autoki-locale value are both ko
  await storeKoreanLocale(page);

  // Act
  await page.goto("/create?internal=1");

  // Assert — the address and the copy stay Japanese, including after the delay seen on 12/4
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
  await page.waitForTimeout(3_000);
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
});

test("opens / in the saved language and leaves /create in Japanese", async ({ page }) => {
  // Arrange
  await storeKoreanLocale(page);

  // Act — a fresh arrival at the root honors the switcher cookie
  await page.goto("/?internal=1");

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/ko");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await page.waitForTimeout(3_000);
  await expect(page).toHaveURL((url) => url.pathname === "/ko");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");

  // Act — an unprefixed page is Japanese even when the cookie is ko
  await page.goto("/create?internal=1");

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
  await page.waitForTimeout(3_000);
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
});

test("stays on /create when the Japanese edit page links there and Korean was saved", async ({
  page,
}) => {
  // Arrange — the edit URL is unprefixed, so it is Japanese
  await storeKoreanLocale(page);
  await page.goto(`/e/${EDIT_EVENT_ID}/edit?internal=1`);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");

  // Act
  await page.locator("header").getByRole("link", { name: "イベントを作成", exact: true }).click();

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
  await page.waitForTimeout(3_000);
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
});

test("still opens /ko/create when 한국어 is clicked, and Back returns to Japanese", async ({
  page,
}) => {
  // Arrange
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
  await expect(page).toHaveURL((url) => url.pathname === "/ko/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await page.waitForTimeout(3_000);
  await expect(page).toHaveURL((url) => url.pathname === "/ko/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
});

test("still opens /ko/create on a direct visit after /create", async ({ page }) => {
  // Arrange
  await storeKoreanLocale(page);
  await page.goto("/create?internal=1");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");

  // Act
  await page.goto("/ko/create?internal=1");

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/ko/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await page.waitForTimeout(3_000);
  await expect(page).toHaveURL((url) => url.pathname === "/ko/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
});
