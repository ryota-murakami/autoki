import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/coverage";

const CREATE = {
  title: "[test] dark theme ui",
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range" as const,
  rangeStart: "2026-12-28",
  rangeEnd: "2026-12-29",
  timeStartMinutes: 10 * 60,
  timeEndMinutes: 12 * 60,
  slotDurationMinutes: 60,
};

/**
 * Relative luminance of a computed CSS color.
 *
 * Canvas parses `lab()` and `oklab()`, which Chromium returns for Tailwind v4
 * tokens. The dark-theme checks call this on a cell fill or a glyph color.
 *
 * @param page - Page that owns the element.
 * @param selector - Element whose background or text color is read.
 * @param property - `backgroundColor` or `color`.
 * @returns Luminance from 0 (black) to 1 (white).
 */
async function luminance(
  page: Page,
  selector: string,
  property: "backgroundColor" | "color",
): Promise<number> {
  return page.locator(selector).first().evaluate((el, prop) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d");
    if (!ctx) return 0;
    ctx.fillStyle = getComputedStyle(el)[prop];
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    const lin = (channel: number) => {
      const value = channel / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r ?? 0) + 0.7152 * lin(g ?? 0) + 0.0722 * lin(b ?? 0);
  }, property);
}

test("paints the dark theme page background #121212 and keeps the light theme", async ({
  page,
}) => {
  // Arrange / Act — light first, so a token remap cannot leak into the pale page
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/?internal=1");
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const lightFg = await page.evaluate(() => getComputedStyle(document.body).color);
  const lightCreate = page.locator("[data-header-create]").first();
  await expect(lightCreate).toBeVisible();
  const lightCreateBg = await lightCreate.evaluate((el) => getComputedStyle(el).backgroundColor);

  // Assert
  expect(lightBg).toBe("rgb(248, 250, 252)");
  expect(lightFg).toBe("rgb(15, 23, 42)");

  // Act — OS dark scheme
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/?internal=1");
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const darkFg = await page.evaluate(() => getComputedStyle(document.body).color);
  const create = page.locator("[data-header-create]").first();
  await expect(create).toBeVisible();
  const createBg = await create.evaluate((el) => getComputedStyle(el).backgroundColor);

  // Assert — charcoal page, white type, emerald CTA unchanged
  expect(darkBg).toBe("rgb(18, 18, 18)");
  expect(darkFg).toBe("rgb(255, 255, 255)");
  expect(createBg).toBe(lightCreateBg);
});

test("keeps a hovered 不可 cell readable in the dark theme", async ({ page, request }) => {
  // Arrange
  await page.emulateMedia({ colorScheme: "dark" });
  const created = await request.post("/api/events?internal=1", {
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.81" },
    data: CREATE,
  });
  expect(created.status()).toBe(200);
  const event = (await created.json()) as { id: string };
  await page.goto(`/e/${event.id}?internal=1`);
  const cell = page.locator("[data-answer-state]").first();
  await cell.click();
  await cell.click();
  await cell.click();

  // Act
  await expect(page.locator("[data-answer-state='no']").first()).toBeVisible();
  await page.locator("[data-answer-state='no']").first().hover();

  // Assert — hover used to paint rose-200 under near-white text
  const fill = await luminance(page, "[data-answer-state='no']", "backgroundColor");
  const ink = await luminance(page, "[data-answer-state='no']", "color");
  expect(fill).toBeLessThan(0.2);
  expect(ink).toBeGreaterThan(0.7);
});

test("paints a mid-score heatmap cell dark in the dark theme", async ({ page, request }) => {
  // Arrange — two answers leave a 0.5 cell that used to stay emerald-200
  await page.emulateMedia({ colorScheme: "dark" });
  const created = await request.post("/api/events?internal=1", {
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.82" },
    data: { ...CREATE, title: "[test] dark heatmap" },
  });
  expect(created.status()).toBe(200);
  const event = (await created.json()) as { id: string; organizerKey: string };
  const loaded = await request.get(`/api/events/${event.id}?internal=1`);
  const { slotKeys } = (await loaded.json()) as { slotKeys: string[] };
  const mid = slotKeys[1];
  expect(mid).toBeTruthy();
  await request.post(`/api/events/${event.id}/availability?internal=1`, {
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.83" },
    data: {
      displayName: "A",
      answers: { [slotKeys[0]!]: "yes", [mid!]: "maybe" },
      answersVersion: 3,
    },
  });
  await request.post(`/api/events/${event.id}/availability?internal=1`, {
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.84" },
    data: {
      displayName: "B",
      answers: { [slotKeys[0]!]: "yes", [slotKeys[2]!]: "yes" },
      answersVersion: 3,
    },
  });

  // Act
  await page.goto(`/e/${event.id}/results?key=${event.organizerKey}&internal=1`);
  await expect(page.getByRole("heading", { name: "集計結果", exact: true })).toBeVisible();
  const midCell = page.locator("table td > div").filter({ hasText: "0.5" }).first();
  await expect(midCell).toBeVisible();

  // Assert
  const fill = await midCell.evaluate((el) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d");
    if (!ctx) return 1;
    ctx.fillStyle = getComputedStyle(el).backgroundColor;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    const lin = (channel: number) => {
      const value = channel / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r ?? 0) + 0.7152 * lin(g ?? 0) + 0.0722 * lin(b ?? 0);
  });
  expect(fill).toBeLessThan(0.25);
});

test("matches meeting-planner legend swatches to the dark table cells", async ({ page }) => {
  // Arrange
  await page.emulateMedia({ colorScheme: "dark" });

  // Act
  await page.goto("/jisa/keisan?date=2026-11-15&tz=Asia/Tokyo,Asia/Seoul&internal=1");

  // Assert — Japanese calculator
  const overlapSwatch = page.locator("ul li span[aria-hidden]").nth(0);
  const workingSwatch = page.locator("ul li span[aria-hidden]").nth(1);
  await expect(overlapSwatch).toHaveClass(/dark:bg-emerald-700/);
  await expect(workingSwatch).toHaveClass(/dark:bg-emerald-950\/40/);
  const overlapCell = page.locator("td[class*='dark:bg-emerald-700']").first();
  await expect(overlapCell).toBeVisible();
  const swatchFill = await overlapSwatch.evaluate((el) => getComputedStyle(el).backgroundColor);
  const cellFill = await overlapCell.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(swatchFill).toBe(cellFill);

  // Act — English planner uses the same tool
  await page.goto("/en/meeting-planner?date=2026-11-15&tz=Asia/Tokyo,Asia/Seoul&internal=1");

  // Assert
  await expect(page.locator("ul li span[aria-hidden]").nth(0)).toHaveClass(/dark:bg-emerald-700/);
  await expect(page.locator("ul li span[aria-hidden]").nth(1)).toHaveClass(/dark:bg-emerald-950\/40/);
});

test("shows the whole 決定 button on the create calendar at 1280x800", async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/create?internal=1");

  // Act
  await page.getByLabel("開始日").click();
  const dialog = page.getByRole("dialog");
  const done = page.getByRole("button", { name: "決定", exact: true });
  await expect(dialog).toBeVisible();
  await expect(done).toBeVisible();

  // Assert — the button used to show only its top edge
  const dialogBox = await dialog.boundingBox();
  const doneBox = await done.boundingBox();
  expect(dialogBox).not.toBeNull();
  expect(doneBox).not.toBeNull();
  expect(doneBox!.y).toBeGreaterThanOrEqual(dialogBox!.y - 1);
  expect(doneBox!.y + doneBox!.height).toBeLessThanOrEqual(dialogBox!.y + dialogBox!.height + 1);
  expect(doneBox!.y + doneBox!.height).toBeLessThanOrEqual(800);
  await expect(dialog.locator("[data-date]").last()).toBeVisible();
  await done.click();
  await expect(dialog).toHaveCount(0);
});
