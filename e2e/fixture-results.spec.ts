import { expect, test } from "./fixtures/coverage";
import {
  BASELINE_EVENT_ID,
  BASELINE_NO_NAME,
  BASELINE_ORGANIZER_KEY,
  BASELINE_TITLE,
  BASELINE_YES_NAME,
} from "./fixtures/baseline";

test("shows the seeded answers on the organizer results page", async ({ page }) => {
  // Arrange — globalSetup inserted the baseline fixture into data/e2e.db
  const sharePath = `/e/${BASELINE_EVENT_ID}?internal=1`;
  const resultsPath = `/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}&internal=1`;

  // Act
  await page.goto(sharePath);

  // Assert — the answer screen read the fixture title from the file database
  await expect(page.getByText(BASELINE_TITLE, { exact: true })).toBeVisible();

  // Act
  await page.goto(resultsPath);

  // Assert — both seeded people are on the organizer table
  await expect(page.getByRole("heading", { name: "集計結果", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "おすすめの時間帯", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "この時間で確定", exact: true })).toBeVisible();
  await expect(page.getByText("いちばん重なる時間", { exact: true })).toHaveCount(0);
  const yesRow = page.getByRole("row").filter({
    has: page.getByText(BASELINE_YES_NAME, { exact: true }),
  });
  await expect(yesRow.locator("[data-answer-state='yes']").first()).toBeVisible();
  const noRow = page.getByRole("row").filter({
    has: page.getByText(BASELINE_NO_NAME, { exact: true }),
  });
  await expect(noRow.locator("[data-answer-state='no']").first()).toBeVisible();
});
