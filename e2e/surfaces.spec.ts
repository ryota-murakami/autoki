import { expect, flushTracked, test, trackPage } from "./fixtures/coverage";
import { BLOG_INDEX_EN, BLOG_INDEX_JA, BLOG_POST_EN, BLOG_POST_JA } from "./screens";

test("switches the marketing page to English and Korean", async ({ page }) => {
  // Arrange
  await page.goto("/?internal=1");

  // Act
  await page.getByRole("navigation", { name: "言語" }).getByRole("link", { name: "English" }).click();

  // Assert
  await expect(page).toHaveURL(/\/en/);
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
    await expect(page).toHaveURL((url) => url.pathname === "/jisa");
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

  // Assert — the timezone select says times follow the viewer
  await expect(page.locator("[data-timezone-auto-hint]")).toHaveText(
    "現地時間で自動表示されます。いつでも切り替えられます。",
  );

  // Act
  await page.getByLabel("表示名").fill("E2Eデモ");
  await page.locator("[data-answer-state='unanswered']").first().click();
  await page.locator("form").getByRole("button", { name: "回答を送信", exact: true }).click();

  // Assert — the demo never leaves the page, and results keep the same hint
  await expect(page).toHaveURL(/\/demo/);
  await expect(page.getByText("E2Eデモ", { exact: true })).toBeVisible();
  await expect(page.locator("[data-timezone-auto-hint]")).toHaveText(
    "現地時間で自動表示されます。いつでも切り替えられます。",
  );
});

test("shows the timezone auto hint on English and Korean demo", async ({ page }) => {
  // Arrange / Act
  await page.goto("/en/demo?internal=1");

  // Assert
  await expect(page.locator("[data-timezone-auto-hint]")).toHaveText(
    "Shown in each viewer's local time. Switch anytime.",
  );

  // Act
  await page.goto("/ko/demo?internal=1");

  // Assert
  await expect(page.locator("[data-timezone-auto-hint]")).toHaveText(
    "각자 현지 시간으로 자동 표시됩니다. 언제든 바꿀 수 있어요.",
  );
});

test("hides 한국어 on the calculator and the diary", async ({ page }) => {
  // Arrange / Act — the calculator has no Korean page
  await page.goto("/jisa/keisan?date=2026-11-15&internal=1");

  // Assert — 日本語 and English stay. 한국어 is not a link to the English planner.
  const japanese = page.getByRole("navigation", { name: "言語" });
  await expect(japanese.getByRole("link", { name: "English", exact: true })).toBeVisible();
  await expect(japanese.getByRole("link", { name: "한국어", exact: true })).toHaveCount(0);
  await expect(page.locator('a[hreflang="ko"]')).toHaveCount(0);

  // Act — a diary post also has no Korean article
  await page.goto("/blog/2026-10-22-hello?internal=1");

  // Assert
  await expect(page.getByRole("navigation", { name: "言語" }).getByRole("link", { name: "한국어", exact: true })).toHaveCount(0);

  // Act — the English calculator is the same screen
  await page.goto("/en/meeting-planner?date=2026-11-15&internal=1");

  // Assert
  await expect(page.getByRole("navigation", { name: "Language" }).getByRole("link", { name: "한국어", exact: true })).toHaveCount(0);

  // Act — home still has a Korean document
  await page.goto("/?internal=1");

  // Assert
  await expect(page.getByRole("navigation", { name: "言語" }).getByRole("link", { name: "한국어", exact: true })).toBeVisible();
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

test("copies a diary link and opens the English sample post", async ({ page, context }) => {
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
  await expect(page.getByRole("status")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("コピーしました");

  // Act
  await page.goto(`${BLOG_INDEX_EN}?internal=1`);

  // Assert
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Blog", exact: true })).toBeVisible();

  // Act — the English post shows the same chip
  await page.goto(`${BLOG_POST_EN}?internal=1`);
  await expect(page.getByRole("heading", { name: "Hello. I'm Max, an AI.", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Copy link", exact: true }).click();

  // Assert — the English chip shows the words, not only the button name
  await expect(page.getByRole("status")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Copied");
});

test("shows the not-found page in the language of the URL", async ({ page }) => {
  // Act / Assert — an unknown Japanese path stays on the Japanese 404
  const response = await page.goto("/this-page-is-missing?internal=1");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "ページが見つかりません", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "言語" }).getByRole("link", { name: "한국어", exact: true })).toHaveCount(0);

  // Act / Assert — `/en` does not fall through to the Japanese root 404
  const english = await page.goto("/en/this-page-is-missing?internal=1");
  expect(english?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Page not found", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Language" }).getByRole("link", { name: "한국어", exact: true })).toHaveCount(0);

  // Act / Assert — `/ko` stays on the Korean 404
  const korean = await page.goto("/ko/this-page-is-missing?internal=1");
  expect(korean?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await expect(page.getByRole("heading", { name: "페이지를 찾을 수 없습니다", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "언어" }).getByRole("link", { name: "한국어", exact: true })).toBeVisible();
  await expect(page.locator('a[hreflang="ko"][href*="meeting-planner"]')).toHaveCount(0);
});
