import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures/coverage";
import { BASELINE_EVENT_ID } from "./fixtures/baseline";
import { submitCreateForm } from "./schedule-flow";

const DRAFT_KEY = "autoki-create-draft";

/**
 * Record analytics event names posted while the test runs.
 *
 * @param page - Page under test.
 * @returns The list, filled as requests leave the browser.
 */
function watchAnalytics(page: Page): string[] {
  const types: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "POST" || !request.url().includes("/api/analytics")) return;
    try {
      const body = request.postDataJSON() as { type?: string } | null;
      if (body?.type) types.push(body.type);
    } catch {
      // A non-JSON body is not one of these events.
    }
  });
  return types;
}

/**
 * Minimal valid draft the create form can restore.
 *
 * @param title - Title stored in the draft.
 * @param savedAt - ISO stamp. Defaults to now.
 */
function draftBlob(title: string, savedAt = new Date().toISOString()): string {
  return JSON.stringify({
    v: 1,
    savedAt,
    title,
    intent: "schedule",
    dateMode: "range",
    rangeStart: "2026-12-21",
    rangeEnd: "2026-12-27",
    excludedDays: [],
    specificDays: [],
    specificDatetimes: [],
    newDate: "2026-12-21",
    newTimeMinutes: 600,
    timeStartMinutes: 540,
    timeEndMinutes: 600,
    slotDurationMinutes: 60,
    timezone: "Asia/Tokyo",
    timezoneForcedOpen: false,
    allowMaybe: true,
    fixedBlocks: [{ date: "2026-12-21", startMinutes: 540, endMinutes: 660 }],
    organizerKey: "must-not-restore",
  });
}

test("saves a typed title and restores it after a reload", async ({ page }) => {
  // Arrange
  const types = watchAnalytics(page);
  const title = `[test] 下書き ${Date.now()}`;
  await page.goto("/create?internal=1");
  await expect(page.locator("#title")).toBeVisible();

  // Act
  await page.locator("#title").fill(title);
  await expect
    .poll(async () => page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY))
    .toContain(title);
  await page.reload();

  // Assert
  await expect(page.locator("[data-create-draft-restored]")).toContainText("入力途中の内容を復元しました");
  await expect(page.getByRole("button", { name: "最初から入力する", exact: true })).toBeVisible();
  await expect(page.locator("#title")).toHaveValue(title);
  expect(types).toContain("create_draft_restored");
  const stored = await page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY);
  expect(stored).toContain(title);
  expect(stored).not.toContain("organizerKey");
  expect(stored).not.toContain("must-not-restore");
});

test("start over clears the restored draft and the title", async ({ page }) => {
  // Arrange
  const title = `[test] 消す下書き ${Date.now()}`;
  await page.goto("/create?internal=1");
  await page.locator("#title").fill(title);
  await page.reload();
  await expect(page.locator("[data-create-draft-restored]")).toBeVisible();

  // Act
  await page.getByRole("button", { name: "最初から入力する", exact: true }).click();

  // Assert
  await expect(page.locator("[data-create-draft-restored]")).toHaveCount(0);
  await expect(page.locator("#title")).toHaveValue("");
  expect(await page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY)).toBeNull();
});

test("does not restore a draft older than seven days", async ({ page }) => {
  // Arrange
  await page.goto("/create?internal=1");
  await page.evaluate(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    {
      key: DRAFT_KEY,
      value: draftBlob("[test] 期限切れ", "2026-12-01T00:00:00.000Z"),
    },
  );

  // Act
  await page.reload();

  // Assert
  await expect(page.locator("#title")).toHaveValue("");
  await expect(page.locator("[data-create-draft-restored]")).toHaveCount(0);
});

test("lets a template URL win over a saved draft", async ({ page }) => {
  // Arrange
  await page.goto("/create?internal=1");
  await page.evaluate(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    { key: DRAFT_KEY, value: draftBlob("[test] 下書きに負ける") },
  );

  // Act
  await page.goto("/create?template=bonenkai&internal=1");

  // Assert
  await expect(page.locator("#title")).toHaveValue("忘年会");
  await expect(page.locator("[data-create-draft-restored]")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY)).toContain(
    "[test] 下書きに負ける",
  );
});

test("lets a from= copy win over a saved draft", async ({ page }) => {
  // Arrange
  await page.goto("/create?internal=1");
  await page.evaluate(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    { key: DRAFT_KEY, value: draftBlob("[test] fromに負ける") },
  );

  // Act
  await page.goto(`/create?from=${BASELINE_EVENT_ID}&internal=1`);

  // Assert
  await expect(page.locator("#title")).not.toHaveValue("[test] fromに負ける");
  await expect(page.locator("#title")).toHaveValue("[test] 前提の打ち合わせの続き");
  await expect(page.locator("[data-create-draft-restored]")).toHaveCount(0);
});

test("clears the draft after the event is created", async ({ page }) => {
  // Arrange
  const title = `[test] 作成で消す ${Date.now()}`;
  await page.goto("/create?internal=1");
  await page.locator("#title").fill(title);
  await expect
    .poll(async () => page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY))
    .toContain(title);

  // Act
  await submitCreateForm(page, "イベントを作成");
  await expect(page).toHaveURL((url) => /\/e\/[^/]+\/created$/.test(url.pathname));
  await page.goto("/create?internal=1");

  // Assert — the hour-old notice can show, and the unfinished banner must not
  await expect(page.locator("#title")).toHaveValue("");
  await expect(page.locator("[data-create-draft-restored]")).toHaveCount(0);
  await expect(page.locator("[data-recreate-hint]")).toContainText(title);
});

test("opens a blank form when the stored draft is broken", async ({ page }) => {
  // Arrange
  await page.goto("/create?internal=1");
  await page.evaluate((key) => {
    localStorage.setItem(key, "{broken");
  }, DRAFT_KEY);

  // Act
  await page.reload();

  // Assert
  await expect(page.locator("#title")).toBeVisible();
  await expect(page.locator("#title")).toHaveValue("");
  await expect(page.locator("[data-create-draft-restored]")).toHaveCount(0);
  await expect(page.locator("#create-event-form").getByRole("button", { name: "イベントを作成", exact: true })).toBeVisible();
});

test("shows the English and Korean restore lines", async ({ page }) => {
  // Arrange
  await page.goto("/en/create?internal=1");
  await page.locator("#title").fill("[test] draft english");
  await page.reload();

  // Assert
  await expect(page.locator("[data-create-draft-restored]")).toContainText(
    "Restored what you had already filled in",
  );
  await expect(page.getByRole("button", { name: "Start over", exact: true })).toBeVisible();

  // Act
  await page.goto("/ko/create?internal=1");
  await page.locator("#title").fill("[test] 초안 한국어");
  await page.reload();

  // Assert
  await expect(page.locator("[data-create-draft-restored]")).toContainText("작성 중이던 내용을 불러왔습니다");
  await expect(page.getByRole("button", { name: "처음부터 입력하기", exact: true })).toBeVisible();
});
