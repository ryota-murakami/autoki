import { expect, test } from "./fixtures/coverage";
import { submitCreateForm } from "./schedule-flow";

test("offers the event this browser just created on a later create visit", async ({ page }) => {
  // Arrange
  const title = `[test] 前回の予定 ${Date.now()}`;
  await page.goto("/create?internal=1");
  await page.locator("#title").fill(title);
  await submitCreateForm(page, "イベントを作成");
  await expect(page).toHaveURL((url) => /^\/e\/[^/]+\/created$/.test(url.pathname));

  // Act — a blank create visit reads this browser's history
  await page.goto("/create?internal=1");

  // Assert — the notice names this event, so the list does not repeat it
  const hint = page.locator("[data-recreate-hint]");
  await expect(hint).toContainText(title);
  await expect(page.locator("[data-create-recent-copy]")).toHaveCount(0);

  // Act — closing the notice brings the same event back as a copy source
  await hint.getByRole("button", { name: "閉じる", exact: true }).click();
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
