import { expect, test } from "./fixtures/coverage";
import { submitCreateForm } from "./schedule-flow";

test("offers the event this browser just created on a later create visit", async ({ page }) => {
  // Arrange
  const title = `[test] 前回の予定 ${Date.now()}`;
  await page.goto("/create?internal=1");
  await page.locator("#title").fill(title);
  await submitCreateForm(page, "イベントを作成");
  await expect(page).toHaveURL((url) => /^\/ja\/e\/[^/]+\/created$/.test(url.pathname));

  // Act — a blank create visit reads this browser's history
  await page.goto("/create?internal=1");

  // Assert — the list sits above the form, without a scroll
  const recent = page.locator("[data-create-recent-copy]");
  await expect(recent.getByRole("heading", { name: "前に作った予定から作る", exact: true })).toBeVisible();
  const link = recent.getByRole("link", { name: title });
  await expect(link).toBeVisible();
  const box = await recent.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(900);

  // Act — the same prefill as copying a public event
  await link.click();

  // Assert — copying adds 「の続き」, and the list hides because the form is already filled
  await expect(page).toHaveURL(/\/create\?from=/);
  await expect(page.locator("#title")).toHaveValue(`${title}の続き`);
  await expect(page.locator("[data-create-recent-copy]")).toHaveCount(0);
});
