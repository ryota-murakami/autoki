import { mkdirSync } from "node:fs";
import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures/coverage";
import { submitCreateForm } from "./schedule-flow";

mkdirSync("/opt/cursor/artifacts", { recursive: true });

/**
 * Public id from a created or edit path in any locale.
 *
 * @param pathname - `location.pathname`.
 * @returns The id, or an empty string.
 */
function eventIdFromPath(pathname: string): string {
  const match = pathname.match(/\/e\/([^/]+)/);
  return match?.[1] ?? "";
}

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
 * Create one event and return its public id.
 *
 * @param page - Organizer page.
 * @param path - `/create`, `/en/create`, or `/ko/create`.
 * @param title - Title. Must start with `[test]`.
 * @param submitLabel - The create button in that locale.
 * @returns The new event id.
 */
async function createNamedEvent(
  page: Page,
  path: string,
  title: string,
  submitLabel: string,
): Promise<string> {
  await page.goto(`${path}?internal=1`);
  await page.locator("#title").fill(title);
  await submitCreateForm(page, submitLabel);
  await expect(page).toHaveURL((url) => /\/e\/[^/]+\/created$/.test(url.pathname));
  return eventIdFromPath(new URL(page.url()).pathname);
}

test("shows the hour-old notice and opens edit without a new link", async ({ page }) => {
  // Arrange
  const types = watchAnalytics(page);
  const title = `[test] 予備審査 ${Date.now()}`;
  const id = await createNamedEvent(page, "/create", title, "イベントを作成");

  // Act
  await page.goto("/create?internal=1");

  // Assert — the notice sits above the form and keeps the shared URL's id
  const hint = page.locator("[data-recreate-hint]");
  await expect(hint).toContainText("さっき作った");
  await expect(hint).toContainText(title);
  await expect(hint).toContainText("共有したURLはそのままです");
  const editLink = hint.getByRole("link", { name: "直す", exact: true });
  const href = await editLink.getAttribute("href");
  expect(href).toContain(`/e/${id}/edit`);
  expect(href).toContain("key=");
  const key = new URL(href ?? "", "http://localhost").searchParams.get("key");
  expect(key).toBeTruthy();
  await expect(page.locator("#recreate-hint-text")).not.toContainText(key ?? "missing-key");
  await expect(page.locator("[data-create-recent-copy]")).toHaveCount(0);
  await page.screenshot({ path: "/opt/cursor/artifacts/recreate-hint-ja.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "/opt/cursor/artifacts/recreate-hint-ja-mobile.png",
    fullPage: false,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  expect(types).toContain("recreate_hint_view");

  // Act — 直す opens the same event
  await editLink.click();

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === `/e/${id}/edit` && url.searchParams.get("key") === key);
  await expect(page.getByRole("heading", { name: "設定を直す", exact: true })).toBeVisible();
  await expect(page.locator("#title")).toHaveValue(title);
  expect(types).toContain("recreate_hint_edit");
});

test("asks before creating the same title and still allows a new event", async ({ page }) => {
  // Arrange
  const types = watchAnalytics(page);
  const title = `[test] 予備審査 ${Date.now()}`;
  const firstId = await createNamedEvent(page, "/create", title, "イベントを作成");
  await page.goto("/create?internal=1");

  // Act — a different title is not blocked
  await page.locator("#title").fill(`[test] 別件 ${Date.now()}`);
  await submitCreateForm(page, "イベントを作成");

  // Assert
  await expect(page).toHaveURL((url) => /\/e\/[^/]+\/created$/.test(url.pathname));
  expect(eventIdFromPath(new URL(page.url()).pathname)).not.toBe(firstId);
  expect(types).not.toContain("recreate_confirm_view");

  // Act — the same title asks first
  await page.goto("/create?internal=1");
  await page.locator("#title").fill(title);
  await submitCreateForm(page, "イベントを作成");

  // Assert
  const dialog = page.locator("[data-recreate-confirm]");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(title);
  await expect(dialog.getByRole("button", { name: "前のイベントを直す", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "新しく作る", exact: true })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/recreate-confirm-ja.png" });
  expect(types).toContain("recreate_confirm_view");

  // Act
  await dialog.getByRole("button", { name: "新しく作る", exact: true }).click();

  // Assert — a second event exists, and the first id is not reused
  await expect(page).toHaveURL((url) => /\/e\/[^/]+\/created$/.test(url.pathname));
  const secondId = eventIdFromPath(new URL(page.url()).pathname);
  expect(secondId).not.toBe(firstId);
  expect(secondId).not.toBe("");
  expect(types).toContain("recreate_confirm_new");
});

test("the confirm can open the earlier event instead of creating", async ({ page }) => {
  // Arrange
  const types = watchAnalytics(page);
  const title = `[test] 予備審査 ${Date.now()}`;
  const id = await createNamedEvent(page, "/create", title, "イベントを作成");
  await page.goto("/create?internal=1");
  await page.locator("#title").fill(title);
  await submitCreateForm(page, "イベントを作成");
  const dialog = page.locator("[data-recreate-confirm]");
  await expect(dialog).toBeVisible();

  // Act
  await dialog.getByRole("button", { name: "前のイベントを直す", exact: true }).click();

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === `/e/${id}/edit` && url.searchParams.has("key"));
  await expect(page.locator("#title")).toHaveValue(title);
  expect(types).toContain("recreate_confirm_edit");
  await expect(page).not.toHaveURL(/\/created/);
});

test("the close button hides the notice and leaves the form", async ({ page }) => {
  // Arrange
  const title = `[test] 予備審査 ${Date.now()}`;
  await createNamedEvent(page, "/create", title, "イベントを作成");
  await page.goto("/create?internal=1");
  const hint = page.locator("[data-recreate-hint]");
  await expect(hint).toBeVisible();
  await expect(page.locator("[data-create-recent-copy]")).toHaveCount(0);

  // Act
  await hint.getByRole("button", { name: "閉じる", exact: true }).click();

  // Assert
  await expect(hint).toHaveCount(0);
  await expect(page.getByLabel("イベント名")).toBeVisible();
  await expect(page.locator("[data-create-recent-copy]")).toBeVisible();
  await page.reload();
  await expect(page.locator("[data-recreate-hint]")).toHaveCount(0);
});

test("an event older than an hour does not show the notice", async ({ page }) => {
  // Arrange
  await page.goto("/create?internal=1");
  await page.evaluate(() => {
    localStorage.setItem(
      "autoki-created-events",
      JSON.stringify([
        {
          id: "evtOldHint1",
          title: "[test] 古い予定",
          createdAt: "2020-01-01T00:00:00.000Z",
        },
      ]),
    );
  });

  // Act
  await page.reload();

  // Assert
  await expect(page.getByLabel("イベント名")).toBeVisible();
  await expect(page.locator("[data-recreate-hint]")).toHaveCount(0);
});

test("a template still fills the form, with or without a recent event", async ({ page }) => {
  // Arrange / Act — first visit
  await page.goto("/create?template=bonenkai&internal=1");

  // Assert
  await expect(page.locator("#title")).toHaveValue("忘年会");
  await expect(page.locator("[data-recreate-hint]")).toHaveCount(0);

  // Arrange — this device now has a different event
  const title = `[test] 予備審査 ${Date.now()}`;
  await createNamedEvent(page, "/create", title, "イベントを作成");

  // Act
  await page.goto("/create?template=bonenkai&internal=1");

  // Assert — the template title is still what the field shows
  await expect(page.locator("#title")).toHaveValue("忘年会");
  await expect(page.locator("[data-recreate-hint]")).toContainText(title);
});

test("shows the English notice and confirm", async ({ page }) => {
  // Arrange
  const title = `[test] screening ${Date.now()}`;
  const id = await createNamedEvent(page, "/en/create", title, "Create event");

  // Act
  await page.goto("/en/create?internal=1");

  // Assert
  const hint = page.locator("[data-recreate-hint]");
  await expect(hint).toContainText("You made");
  await expect(hint).toContainText(title);
  await expect(hint.getByRole("link", { name: "Fix it", exact: true })).toHaveAttribute(
    "href",
    new RegExp(`/en/e/${id}/edit`),
  );
  await page.screenshot({ path: "/opt/cursor/artifacts/recreate-hint-en.png" });

  // Act
  await page.locator("#title").fill(title);
  await submitCreateForm(page, "Create event");

  // Assert
  const dialog = page.locator("[data-recreate-confirm]");
  await expect(dialog).toContainText("matches an event you just made");
  await page.screenshot({ path: "/opt/cursor/artifacts/recreate-confirm-en.png" });
  await dialog.getByRole("button", { name: "Fix the previous event", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === `/en/e/${id}/edit`);
  await expect(page.getByRole("heading", { name: "Edit settings", exact: true })).toBeVisible();
});

test("shows the Korean notice and confirm", async ({ page }) => {
  // Arrange
  const title = `[test] 예비심사 ${Date.now()}`;
  const id = await createNamedEvent(page, "/ko/create", title, "이벤트 만들기");

  // Act
  await page.goto("/ko/create?internal=1");

  // Assert
  const hint = page.locator("[data-recreate-hint]");
  await expect(hint).toContainText("방금 만든");
  await expect(hint).toContainText(title);
  await expect(hint.getByRole("link", { name: "고치기", exact: true })).toHaveAttribute(
    "href",
    new RegExp(`/ko/e/${id}/edit`),
  );
  await page.screenshot({ path: "/opt/cursor/artifacts/recreate-hint-ko.png" });

  // Act
  await page.locator("#title").fill(title);
  await submitCreateForm(page, "이벤트 만들기");

  // Assert
  const dialog = page.locator("[data-recreate-confirm]");
  await expect(dialog).toContainText("같은 이름입니다");
  await page.screenshot({ path: "/opt/cursor/artifacts/recreate-confirm-ko.png" });
  await dialog.getByRole("button", { name: "이전 이벤트 고치기", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === `/ko/e/${id}/edit`);
  await expect(page.getByRole("heading", { name: "설정 수정", exact: true })).toBeVisible();
});
