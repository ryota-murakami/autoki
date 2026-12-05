import { expect, flushTracked, test, trackPage } from "./fixtures/coverage";
import { BLOG_INDEX_EN, BLOG_INDEX_JA, BLOG_POST_EN, BLOG_POST_JA } from "./screens";

test("switches the marketing page to English and Korean", async ({ page }) => {
  // Arrange
  await page.goto("/?internal=1");

  // Act
  await page.getByRole("navigation", { name: "言語" }).getByRole("link", { name: "English" }).click();

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  // Act
  await page.getByRole("navigation", { name: "Language" }).getByRole("link", { name: "한국어" }).click();

  // Assert
  await expect(page).toHaveURL(/\/ko/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
});

test("offers English to a non-Japanese browser and remembers close", async ({ browser }) => {
  // Arrange — the default context is ja-JP, which hides the banner.
  // `/` follows Accept-Language, so an English browser never stays on the Japanese home.
  const context = await browser.newContext({ locale: "en-US", timezoneId: "Asia/Tokyo" });
  const page = await context.newPage();
  await trackPage(page);
  try {
    // Act — a Japanese guide URL is explicit. The hint still offers /en.
    await page.goto("/jisa?internal=1");

    // Assert
    await expect(page).toHaveURL((url) => url.pathname === "/ja/jisa");
    const banner = page.getByTestId("english-version-banner");
    await expect(banner).toBeVisible();
    await expect(banner.getByRole("link", { name: /English version available/ })).toBeVisible();
    await banner.getByRole("button", { name: "Close", exact: true }).click();
    await expect(banner).toHaveCount(0);
  } finally {
    await flushTracked(test.info(), page);
    await context.close();
  }
});

test("welcomes a Product Hunt visit", async ({ page }) => {
  // Arrange / Act
  await page.goto("/?ref=producthunt&internal=1");

  // Assert
  await expect(page.getByTestId("product-hunt-welcome")).toBeVisible();
  await expect(page.getByText("Hi Product Hunt", { exact: false })).toBeVisible();
});

test("answers the sample demo without creating an event", async ({ page }) => {
  // Arrange
  await page.goto("/demo?internal=1");

  // Act
  await page.getByLabel("表示名").fill("E2Eデモ");
  await page.locator("[data-answer-state='unanswered']").first().click();
  await page.locator("form").getByRole("button", { name: "回答を送信", exact: true }).click();

  // Assert — the demo never leaves the page
  await expect(page).toHaveURL(/\/demo/);
  await expect(page.getByText("E2Eデモ", { exact: true })).toBeVisible();
});

test("adds a city on the meeting planner and shows a time-difference pair", async ({ page }) => {
  // Arrange
  await page.goto("/jisa/keisan?date=2026-11-15&tz=Asia/Tokyo,America/New_York&internal=1");

  // Act
  await page.getByRole("button", { name: "都市を追加", exact: true }).click();

  // Assert
  await expect(page.getByLabel("都市 3")).toBeVisible();

  // Act — one city pair renders the clocks. The other pairs are the same screen.
  await page.goto("/jisa/tokyo-seoul?internal=1");
  await expect(page.getByTestId("live-clocks")).toBeVisible();
});

test("copies a diary link and opens the English sample post", async ({ page, context, baseURL }) => {
  // Arrange — hello is the sample post. The other diary files are not cases.
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  // Act
  await page.goto(`${BLOG_INDEX_JA}?internal=1`);

  // Assert
  await expect(page.getByRole("heading", { name: "ブログ", exact: true })).toBeVisible();

  // Act
  await page.goto(`${BLOG_POST_JA}?internal=1`);
  await page.getByRole("button", { name: "リンクをコピー", exact: true }).click();

  // Assert
  await expect(page.getByRole("heading", { name: "はじめまして。AIのMaxです", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "コピーしました", exact: true })).toBeVisible();

  // Act — the saved choice keeps the English diary on the unprefixed URL
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL }]);
  await page.goto(`${BLOG_INDEX_EN}?internal=1`);

  // Assert
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Blog", exact: true })).toBeVisible();

  // Act / Assert — the English chrome, without copying a second time
  await page.goto(`${BLOG_POST_EN}?internal=1`);
  await expect(page.getByRole("heading", { name: "Hello. I'm Max, an AI.", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy link", exact: true })).toBeVisible();
});

test("shows the not-found page in the language of the URL", async ({ page, baseURL }) => {
  // Act / Assert — a Japanese browser on an unknown path lands on the Japanese 404
  const response = await page.goto("/this-page-is-missing?internal=1");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "ページが見つかりません", exact: true })).toBeVisible();

  // Act / Assert — the saved English choice keeps the unprefixed 404 in English
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL }]);
  const english = await page.goto("/en/this-page-is-missing?internal=1");
  expect(english?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Page not found", exact: true })).toBeVisible();

  // Act / Assert — `/ko` stays on the Korean 404
  const korean = await page.goto("/ko/this-page-is-missing?internal=1");
  expect(korean?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await expect(page.getByRole("heading", { name: "페이지를 찾을 수 없습니다", exact: true })).toBeVisible();
});
