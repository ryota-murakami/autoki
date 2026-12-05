import { expect, test } from "./fixtures/coverage";
import { submitCreateForm } from "./schedule-flow";

test("opens the Japanese created page when /create is submitted after visiting /ko", async ({ page }) => {
  // Arrange — /ko first, then the Japanese screens in the same document when the router allows it
  const title = `[test] 日本語に戻る ${Date.now()}`;
  await page.goto("/ko?internal=1");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");

  // Act — language switch, then the header create link, then submit
  await page.getByRole("link", { name: "日本語", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/ja");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await page.getByRole("link", { name: "イベントを作成", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/ja/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.locator("#title")).toBeVisible();
  await page.locator("#title").fill(title);
  await submitCreateForm(page, "イベントを作成");

  // Assert — the address is the unprefixed created page and the document stays Japanese
  await expect(page).toHaveURL((url) => /^\/ja\/e\/[^/]+\/created$/.test(url.pathname));
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByRole("heading", { name: "イベントを作成しました", exact: true })).toBeVisible();
});

test("opens the Korean created page when the event is created from /ko/create", async ({ page }) => {
  // Arrange
  const title = `[test] 한국어 ${Date.now()}`;
  await page.goto("/ko?internal=1");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");

  // Act — the Korean header opens /ko/create, then the form submits
  await page.getByRole("link", { name: "이벤트 만들기", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/ko/create");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await expect(page.locator("#title")).toBeVisible();
  await page.locator("#title").fill(title);
  await submitCreateForm(page, "이벤트 만들기");

  // Assert
  await expect(page).toHaveURL((url) => /^\/ko\/e\/[^/]+\/created$/.test(url.pathname));
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await expect(page.getByRole("heading", { name: "이벤트를 만들었습니다", exact: true })).toBeVisible();
});
