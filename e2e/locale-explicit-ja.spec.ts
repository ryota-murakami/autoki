import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/coverage";
import { e2ePort } from "./db/env";
import { EDIT_EVENT_ID } from "./fixtures/baseline";

/**
 * Cookie and localStorage values from a visitor who opened Korean once.
 * The unprefixed URL is still explicit Japanese.
 */
async function storeKoreanLocale(page: Page) {
  await page.context().addCookies([
    {
      name: "NEXT_LOCALE",
      value: "ko",
      url: `http://127.0.0.1:${e2ePort()}`,
    },
  ]);
  await page.addInitScript(() => {
    localStorage.setItem("autoki-locale", "ko");
  });
}

async function waitForLocaleLock(page: Page) {
  await page.waitForFunction(() => document.documentElement.dataset.explicitJaLock === "1");
}

test("stays on /create when history moves to /ko/create and Korean was saved", async ({ page }) => {
  // Arrange — NEXT_LOCALE and the legacy autoki-locale value are both ko
  await storeKoreanLocale(page);
  await page.goto("/create?internal=1");
  await waitForLocaleLock(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");

  // Act — a history write, not a click on 한국어
  await page.evaluate(() => {
    history.pushState(null, "", "/ko/create?internal=1");
  });

  // Assert — the address and the copy stay Japanese, including after the delay seen in analytics
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
  await page.waitForTimeout(2_000);
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
});

test("opens / and /create in Japanese when NEXT_LOCALE and autoki-locale are ko", async ({ page }) => {
  // Arrange
  await storeKoreanLocale(page);

  // Act
  await page.goto("/?internal=1");
  await waitForLocaleLock(page);

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.locator("header").getByRole("link", { name: "イベントを作成", exact: true })).toBeVisible();
  await page.waitForTimeout(2_000);
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");

  // Act
  await page.goto("/create?internal=1");
  await waitForLocaleLock(page);

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
  await page.waitForTimeout(2_000);
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
});

test("stays on /create when the Japanese edit page links there and Korean was saved", async ({
  page,
}) => {
  // Arrange — the edit URL is unprefixed, so it is Japanese
  await storeKoreanLocale(page);
  await page.goto(`/e/${EDIT_EVENT_ID}/edit?internal=1`);
  await waitForLocaleLock(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");

  // Act
  await page.locator("header").getByRole("link", { name: "イベントを作成", exact: true }).click();

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
  await page.waitForTimeout(2_000);
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByText("作成の流れ", { exact: true })).toBeVisible();
});

test("still opens /ko/create when 한국어 is clicked", async ({ page }) => {
  // Arrange
  await storeKoreanLocale(page);
  await page.goto("/create?internal=1");
  await waitForLocaleLock(page);

  // Act
  await page.getByRole("navigation", { name: "言語" }).getByRole("link", { name: "한국어" }).click();

  // Assert — an intentional switch is kept, and Back returns to the Japanese page
  await expect(page).toHaveURL((url) => url.pathname === "/ko/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await expect(page.getByText("만드는 방법", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL((url) => url.pathname === "/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
});

test("still opens /ko/create on a direct visit after /create", async ({ page }) => {
  // Arrange
  await storeKoreanLocale(page);
  await page.goto("/create?internal=1");
  await waitForLocaleLock(page);

  // Act — the address bar, which does not fire the page's navigate listener
  await page.goto("/ko/create?internal=1");

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/ko/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
});
