import { expect, test } from "./fixtures/coverage";
import {
  BASELINE_EVENT_ID,
  BASELINE_ORGANIZER_KEY,
  CONFIRMED_EVENT_ID,
  CONFIRMED_ORGANIZER_KEY,
  EMPTY_EVENT_ID,
  EMPTY_ORGANIZER_KEY,
  FIXED_EVENT_ID,
  FIXED_ORGANIZER_KEY,
  TIE_EVENT_ID,
  TIE_ORGANIZER_KEY,
} from "./fixtures/baseline";

/**
 * Open one organizer URL with the internal flag.
 *
 * @param path - Path plus query, without `internal`.
 * @returns The URL Playwright should open.
 */
function internal(path: string): string {
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}internal=1`;
}

test("shows recommended times and confirm on one Japanese card", async ({ page }) => {
  // Arrange / Act
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(internal(`/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`));

  // Assert
  await expect(page.getByRole("heading", { name: "おすすめの時間帯", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "この時間で確定", exact: true })).toBeVisible();
  await expect(page.getByText("いちばん重なる時間", { exact: true })).toHaveCount(0);
  await expect(page.getByText("別の時間にするときは", { exact: false })).toHaveCount(0);
  await expect(page.locator("[data-best-time-zone='Asia/Tokyo']").first()).toContainText("東京 (JST)");
});

test("shows the same card on a phone", async ({ page }) => {
  // Arrange / Act
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(internal(`/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`));

  // Assert
  const heading = page.getByRole("heading", { name: "おすすめの時間帯", exact: true });
  const button = page.getByRole("button", { name: "この時間で確定", exact: true });
  await expect(heading).toBeVisible();
  await expect(button).toBeVisible();
  const headingBox = await heading.boundingBox();
  const buttonBox = await button.boundingBox();
  if (!headingBox || !buttonBox) throw new Error("confirm card has no box");
  expect(buttonBox.width).toBeLessThanOrEqual(390);
  expect(headingBox.y).toBeLessThan(buttonBox.y);
});

test("keeps clear and calendar inside the confirmed card", async ({ page }) => {
  // Arrange / Act
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(internal(`/e/${CONFIRMED_EVENT_ID}/results?key=${CONFIRMED_ORGANIZER_KEY}`));

  // Assert
  await expect(page.getByRole("heading", { name: "おすすめの時間帯", exact: true })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "確定した日程", exact: true })).toHaveCount(0);
  await expect(page.getByText("確定済み", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "確定を解除", exact: true })).toBeVisible();
  const google = page.locator("[data-calendar='google']");
  await expect(google).toHaveCount(1);
  await expect(google).toHaveAttribute("href", /ctz=Asia%2FTokyo/);
  await expect(page.locator("[data-calendar='ics']")).toHaveCount(1);
  await expect(page.locator("[data-best-time-zone='Asia/Tokyo']")).toContainText("東京 (JST)");
  await expect(page.locator("[data-confirmed-state]")).toHaveJSProperty("tagName", "P");
  await expect(page.getByRole("button", { name: "確定済み", exact: true })).toHaveCount(0);
  await expect(page.locator("[data-calendar-emphasis='primary']")).toHaveCount(1);
  await expect(page.getByText("確定した時間はページ上部に出ています", { exact: false })).toHaveCount(0);
});

test("does not promote either tied day", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${TIE_EVENT_ID}/results?key=${TIE_ORGANIZER_KEY}`));

  // Assert — both days can be confirmed, and neither is the primary button
  await expect(page.locator("[data-confirm-slot]")).toHaveCount(2);
  await expect(page.locator("[data-confirm-primary]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "この時間で確定", exact: true })).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "おすすめの時間帯", exact: true })).toHaveCount(1);
  await expect(page.getByText("12月8日", { exact: false })).toBeVisible();
  await expect(page.getByText("12月10日", { exact: false })).toBeVisible();
});

test("shows no confirm card when nobody has answered", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${EMPTY_EVENT_ID}/results?key=${EMPTY_ORGANIZER_KEY}`));

  // Assert
  await expect(page.locator("[data-zero-answer-nudge]")).toBeVisible();
  await expect(page.getByRole("heading", { name: "おすすめの時間帯", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "この時間で確定", exact: true })).toHaveCount(0);
});

test("shows attendance and no confirm button for a decided time", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${FIXED_EVENT_ID}/results?key=${FIXED_ORGANIZER_KEY}`));

  // Assert
  await expect(page.getByText("出欠の佐藤", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "おすすめの時間帯", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "この時間で確定", exact: true })).toHaveCount(0);
});

test("shows one English card and one Korean card", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/en/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`));

  // Assert
  await expect(page.getByRole("heading", { name: "Best times", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Confirm this time", exact: true })).toBeVisible();
  await expect(page.getByText("Best overlap", { exact: true })).toHaveCount(0);
  await expect(page.locator("[data-best-time-zone='Asia/Tokyo']").first()).toContainText("Tokyo (JST)");

  // Act
  await page.goto(internal(`/ko/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`));

  // Assert
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await expect(page.getByRole("heading", { name: "가장 많이 겹치는 시간", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "이 시간으로 확정", exact: true })).toBeVisible();
  await expect(page.getByText("다른 시간 보기", { exact: true })).toHaveCount(0);
});

test("refuses confirm without the organizer key", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${BASELINE_EVENT_ID}/results`));

  // Assert
  await expect(page.getByText("結果を表示する権限がありません", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "この時間で確定", exact: true })).toHaveCount(0);
});
