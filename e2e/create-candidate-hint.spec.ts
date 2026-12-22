import { expect, test } from "./fixtures/coverage";
import { EMPTY_EVENT_ID, EMPTY_ORGANIZER_KEY } from "./fixtures/baseline";

/**
 * Open a create or edit URL with the internal flag.
 *
 * @param path - Path plus query, without `internal`.
 * @returns URL Playwright should open.
 */
function internal(path: string): string {
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}internal=1`;
}

test("shows the filled candidate span under the title and follows a date change", async ({
  page,
}) => {
  // Arrange
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(internal("/create"));
  const hint = page.locator("[data-create-candidate-ready]");
  const title = page.locator("#title");

  // Assert — the first phone screen names the days already filled in
  await expect(title).toBeVisible();
  await expect(hint).toBeVisible();
  await expect(hint).toContainText("候補日は");
  await expect(hint).toContainText("です。名前を入れたら、そのまま作成できます。");
  const firstHint = (await hint.textContent()) ?? "";
  const titleBox = await title.boundingBox();
  const hintBox = await hint.boundingBox();
  const stickyBar = page.locator("div.fixed.inset-x-0.bottom-0");
  const stickyBox = await stickyBar.boundingBox();
  expect(titleBox).not.toBeNull();
  expect(hintBox).not.toBeNull();
  expect(stickyBox).not.toBeNull();
  expect(hintBox!.y).toBeGreaterThan(titleBox!.y);
  // The sticky create bar must not cover the hint on the first phone screen.
  expect(hintBox!.y + hintBox!.height).toBeLessThan(stickyBox!.y);

  // Act — a narrower phone wraps the chips and drops the hint into the bar
  await page.setViewportSize({ width: 375, height: 844 });

  // Assert — the whole hint stays readable, and the bar yields if it would cover it
  await expect(hint).toBeVisible();
  const narrowHint = await hint.boundingBox();
  expect(narrowHint).not.toBeNull();
  expect(narrowHint!.y + narrowHint!.height).toBeLessThan(844);
  if ((await stickyBar.count()) > 0) {
    const narrowBar = await stickyBar.boundingBox();
    expect(narrowBar).not.toBeNull();
    expect(narrowHint!.y + narrowHint!.height).toBeLessThan(narrowBar!.y);
  }

  // Act — leave the first remaining day out
  const firstDay = page.locator("[data-range-day]").first();
  await firstDay.scrollIntoViewIfNeeded();
  await firstDay.click();

  // Assert — the hint follows the days that are still candidates
  await expect(hint).not.toHaveText(firstHint);
  await expect(hint).toContainText("候補日は");
});

test("hides the candidate hint for attendance, an empty day list, and edit", async ({
  page,
}) => {
  // Arrange
  await page.goto(internal("/create"));
  const hint = page.locator("[data-create-candidate-ready]");
  await expect(hint).toBeVisible();

  // Act / Assert — a missing title still keeps the hint next to the error
  await page.locator("#create-event-form").getByRole("button", { name: "イベントを作成", exact: true }).click();
  await expect(page.locator("#create-title-error")).toBeVisible();
  await expect(hint).toBeVisible();
  await expect(page.locator("#title")).toHaveAttribute(
    "aria-describedby",
    "create-title-error create-candidate-ready",
  );

  // Act / Assert — a decided time is not a candidate list
  await page.getByRole("button", { name: "日時を決めて出欠を聞く" }).click();
  await expect(hint).toHaveCount(0);

  // Act / Assert — specific days start with none selected
  await page.getByRole("button", { name: "日程を調整する" }).click();
  await page.getByRole("button", { name: "日付を個別に選択", exact: true }).click();
  await expect(hint).toHaveCount(0);

  // Act — one specific day is a single date, not a span
  const chips = page.locator("[data-day]");
  await chips.nth(0).click();
  await expect(hint).toBeVisible();
  await expect(hint).not.toContainText("〜");
  await chips.nth(2).click();
  await expect(hint).toContainText("〜");

  // Act / Assert — the datetime composer already holds one candidate day
  await page.getByRole("button", { name: "日時を個別に追加", exact: true }).click();
  await expect(hint).toBeVisible();
  await expect(hint).not.toContainText("〜");

  // Act / Assert — every range day left out is zero candidates
  await page.getByRole("button", { name: "期間で指定", exact: true }).click();
  await expect(hint).toBeVisible();
  const days = page.locator("[data-range-day]");
  const count = await days.count();
  for (let index = 0; index < count; index += 1) {
    await days.nth(index).click();
  }
  await expect(hint).toHaveCount(0);

  // Act / Assert — edit is not a new create
  await page.goto(
    internal(`/e/${EMPTY_EVENT_ID}/edit?key=${encodeURIComponent(EMPTY_ORGANIZER_KEY)}`),
  );
  await expect(page.getByLabel("イベント名")).toBeVisible();
  await expect(hint).toHaveCount(0);
});

test("shows the candidate hint in English and Korean", async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 390, height: 844 });

  // Act
  await page.goto(internal("/en/create"));
  const hint = page.locator("[data-create-candidate-ready]");
  const stickyBar = page.locator("div.fixed.inset-x-0.bottom-0");

  // Assert — English stays above the sticky create bar
  await expect(hint).toContainText("are set. Enter a title to create.");
  const enHint = await hint.boundingBox();
  const enBar = await stickyBar.boundingBox();
  expect(enHint).not.toBeNull();
  expect(enBar).not.toBeNull();
  expect(enHint!.y + enHint!.height).toBeLessThan(enBar!.y);

  // Act
  await page.goto(internal("/ko/create"));

  // Assert — Korean stays above the sticky create bar
  await expect(hint).toContainText(
    "이 이미 들어가 있습니다. 이벤트 이름을 넣으면 바로 만들 수 있습니다.",
  );
  const koHint = await hint.boundingBox();
  const koBar = await stickyBar.boundingBox();
  expect(koHint).not.toBeNull();
  expect(koBar).not.toBeNull();
  expect(koHint!.y + koHint!.height).toBeLessThan(koBar!.y);
});

test("keeps the restored draft notice and the title hint on screen together", async ({
  page,
}) => {
  // Arrange
  await page.goto(internal("/create"));
  await page.locator("#title").fill("[test] 案内と下書き");
  await page.reload();

  // Assert — restore sits above the card, and the hint stays under the title
  await expect(page.locator("[data-create-draft-restored]")).toBeVisible();
  await expect(page.locator("[data-create-candidate-ready]")).toBeVisible();
  await expect(
    page.locator("#create-event-form").getByRole("button", { name: "イベントを作成", exact: true }),
  ).toBeVisible();
});
