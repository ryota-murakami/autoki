import { expect, test } from "./fixtures/coverage";
import {
  ANSWER_EVENT_ID,
  BASELINE_EVENT_ID,
  BASELINE_ORGANIZER_KEY,
  CONFIRMED_EVENT_ID,
  CONFIRMED_ORGANIZER_KEY,
  CONFIRM_TARGET_ID,
  CONFIRM_TARGET_KEY,
  EDIT_EVENT_ID,
  EDIT_ORGANIZER_KEY,
  EMPTY_EVENT_ID,
  EMPTY_ORGANIZER_KEY,
  FIXED_EVENT_ID,
  FIXED_ORGANIZER_KEY,
  MAYBE_EVENT_ID,
  MAYBE_ORGANIZER_KEY,
  NO_MAYBE_EVENT_ID,
  SLOT_EVENT_ID,
  SLOT_ORGANIZER_KEY,
} from "./fixtures/baseline";

/**
 * Open one organizer URL with the internal flag.
 *
 * Specs call this so analytics drops the hit and the key stays in the query.
 *
 * @param path - Path plus query, without `internal`.
 * @returns The URL Playwright should open.
 */
function internal(path: string): string {
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}internal=1`;
}

test("shows a title error, then the timezone, date modes, and maybe switch", async ({ page }) => {
  // Arrange
  await page.goto(internal("/create"));

  // Act — an empty submit stays on the form
  await page.locator("#create-event-form").getByRole("button", { name: "イベントを作成", exact: true }).click();

  // Assert
  await expect(page.locator("#create-title-error")).toHaveText("イベント名を入力してください");

  // Act — typing does not create an event
  await page.getByLabel("イベント名").fill("[test] 入力途中");
  await page.getByRole("button", { name: "変更する", exact: true }).click();

  // Assert
  await expect(page.locator("#timezone")).toBeVisible();
  await page.getByRole("button", { name: "閉じる", exact: true }).click();
  await expect(page.locator("#timezone")).toHaveCount(0);

  // Act / Assert — each date mode explains itself
  await page.getByRole("button", { name: "日付を個別に選択", exact: true }).click();
  await expect(page.getByText("出したい日をタップしてください。緑になった日が候補です。")).toBeVisible();
  await page.getByRole("button", { name: "日時を個別に追加", exact: true }).click();
  await expect(page.getByText("上の日付と時刻が候補になります。別の日時は「追加」で足せます。")).toBeVisible();
  await page.getByRole("button", { name: "期間で指定", exact: true }).click();
  await page.getByLabel("開始日").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");

  // Act / Assert — たぶん turns off without a dialog when nobody has answered
  await page.getByRole("switch").click();
  await expect(page.getByRole("switch")).toHaveAttribute("data-switch", "off");

  // Act / Assert — a decided time replaces the range picker
  await page.getByRole("button", { name: "日時を決めて出欠を聞く" }).click();
  await expect(page.getByRole("button", { name: "別の日時を追加", exact: true })).toBeVisible();
});

test("shows the English and Korean create errors without saving", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal("/en/create"));
  await page.locator("#create-event-form").getByRole("button", { name: "Create event", exact: true }).click();

  // Assert
  await expect(page.locator("#create-title-error")).toHaveText("Please enter an event title");
  await page.getByRole("button", { name: "Ask who can attend" }).click();
  await expect(page.getByRole("button", { name: "Add another date", exact: true })).toBeVisible();

  // Act
  await page.goto(internal("/ko/create"));
  await page.locator("#create-event-form").getByRole("button", { name: "이벤트 만들기", exact: true }).click();

  // Assert
  await expect(page.locator("#create-title-error")).toHaveText("이벤트 이름을 입력해 주세요");
  await page.getByRole("button", { name: "참석 여부 묻기" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
});

test("rejects a blank answer, then saves yes and an update", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${ANSWER_EVENT_ID}`));

  // Act / Assert — a phone-width miss keeps the error and the grid above the bar
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("form").getByRole("button", { name: "回答を送信", exact: true }).click();
  const nameError = page.getByText("表示名を入力してください", { exact: true });
  await expect(nameError).toBeVisible();
  const name = page.getByLabel("表示名");
  await expect(name).toBeFocused();
  const nameErrorBox = await nameError.boundingBox();
  expect(nameErrorBox).not.toBeNull();
  expect(nameErrorBox!.y).toBeGreaterThanOrEqual(0);
  expect(nameErrorBox!.y + nameErrorBox!.height).toBeLessThanOrEqual(844);
  await name.fill("E2E回答の佐藤");
  await page.locator("form").getByRole("button", { name: "回答を送信", exact: true }).click();
  const slotsError = page.getByText("少なくとも1つの時間帯を選んでください", { exact: true });
  await expect(slotsError).toBeVisible();
  const grid = page.locator("[data-answer-grid][data-slots-missing]");
  await expect(grid).toBeVisible();
  const bar = page.locator("[data-answer-submit-bar]");
  await expect.poll(async () => {
    const gridBox = await grid.boundingBox();
    const barBox = await bar.boundingBox();
    if (!gridBox || !barBox) return false;
    return gridBox.y + gridBox.height <= barBox.y + 1;
  }).toBe(true);
  const slotsErrorBox = await slotsError.boundingBox();
  expect(slotsErrorBox).not.toBeNull();
  expect(slotsErrorBox!.y + slotsErrorBox!.height).toBeLessThanOrEqual(844);
  await page.setViewportSize({ width: 1280, height: 900 });

  // Act — yes, then たぶん, then send
  const cell = page.locator("[data-answer-state='unanswered']").first();
  await cell.click();
  await expect(page.locator("[data-answer-state='yes']").first()).toBeVisible();
  await page.locator("[data-answer-state='yes']").first().click();
  await expect(page.locator("[data-answer-state='maybe']").first()).toBeVisible();
  await page.locator("form").getByRole("button", { name: "回答を送信", exact: true }).click();

  // Assert — the create link is on screen without scrolling
  await expect(page.getByRole("heading", { name: "回答を送信しました", exact: true })).toBeVisible();
  const createLink = page.getByRole("link", { name: "無料で作る（登録不要・約1分）", exact: true });
  await expect(createLink).toBeVisible();
  const box = await createLink.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(900);

  // Act — change the same answer
  await page.getByRole("button", { name: "回答済み・変更する", exact: true }).click();
  await page.getByLabel("表示名").fill("E2E回答の更新");
  await page.locator("form").getByRole("button", { name: "回答を更新", exact: true }).click();
  await expect(page.getByRole("heading", { name: "回答を送信しました", exact: true })).toBeVisible();
});

test("skips たぶん when the event turned it off", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${NO_MAYBE_EVENT_ID}`));

  // Act — grey opens on 行ける, the next tap is 不可
  await page.locator("[data-answer-state='unanswered']").first().click();
  await page.locator("[data-answer-state='yes']").first().click();

  // Assert
  await expect(page.locator("[data-answer-state='no']").first()).toBeVisible();
  await expect(page.locator("[data-answer-state='maybe']")).toHaveCount(0);
});

test("sends attendance for a decided time", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${FIXED_EVENT_ID}`));
  await page.getByLabel("表示名").fill("E2E出欠の田中");

  // Act
  await page.getByRole("button", { name: "参加", exact: true }).click();
  await page.getByRole("button", { name: "出欠を送る", exact: true }).click();

  // Assert
  await expect(page.getByRole("heading", { name: "回答を送信しました", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "無料で作る（登録不要・約1分）", exact: true })).toBeVisible();
});

test("shows an empty grid, a confirmed time, and the results error states", async ({
  page,
  context,
}) => {
  // Arrange — the green card copies the answer link while nobody has replied
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  // Act / Assert — nobody has answered
  await page.goto(internal(`/e/${EMPTY_EVENT_ID}/results?key=${EMPTY_ORGANIZER_KEY}`));
  await expect(page.getByText("まだ回答がありません。回答用リンクをグループに送りましょう", { exact: true })).toBeVisible();
  await expect(page.getByText("まだ回答がありません。共有リンクを送って回答を集めましょう。", { exact: true })).toHaveCount(0);
  const nudge = page.locator("[data-zero-answer-nudge]");
  await expect(nudge).toBeVisible();
  await nudge.getByRole("button", { name: "コピー", exact: true }).click();
  await expect(nudge.getByRole("button", { name: "コピーしました", exact: true })).toBeVisible();

  // Act / Assert — the seeded confirmation stays
  await page.goto(internal(`/e/${CONFIRMED_EVENT_ID}/results?key=${CONFIRMED_ORGANIZER_KEY}`));
  await expect(page.getByRole("button", { name: "確定を解除", exact: true })).toBeVisible();
  await expect(page.locator("[data-calendar='ics']").first()).toBeVisible();

  // Act / Assert — English and Korean read the same row
  await page.goto(internal(`/en/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`));
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();
  await page.goto(internal(`/ko/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`));
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");

  // Act / Assert — missing key, wrong event
  await page.goto(internal(`/e/${BASELINE_EVENT_ID}/results`));
  await expect(page.getByText("結果を表示する権限がありません", { exact: true })).toBeVisible();
  await page.goto(internal("/e/missingEvent1/results?key=missing-key"));
  await expect(page.getByRole("heading", { name: "ページが見つかりません", exact: true })).toBeVisible();
  await page.goto(internal("/e/missingEvent1"));
  await expect(page.getByRole("heading", { name: "ページが見つかりません", exact: true })).toBeVisible();
});

test("confirms a seeded time and then clears it", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${CONFIRM_TARGET_ID}/results?key=${CONFIRM_TARGET_KEY}`));

  // Act
  await expect(page.getByRole("heading", { name: "おすすめの時間帯", exact: true })).toHaveCount(1);
  await expect(page.getByText("いちばん重なる時間", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "この時間で確定", exact: true }).click();

  // Assert — one card keeps clear, Google, and the JST label
  await expect(page.getByRole("button", { name: "確定を解除", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "確定した日程", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "おすすめの時間帯", exact: true })).toHaveCount(1);
  const google = page.locator("[data-calendar='google']").first();
  await expect(google).toBeVisible();
  await expect(google).toHaveAttribute("href", /calendar\.google\.com/);
  await expect(google).toHaveAttribute("href", /ctz=Asia%2FTokyo/);
  await expect(page.locator("[data-calendar='ics']").first()).toBeVisible();
  await expect(page.locator("[data-best-time-zone='Asia/Tokyo']").first()).toContainText("日本標準時");

  // Act / Assert
  await page.getByRole("button", { name: "確定を解除", exact: true }).click();
  await expect(page.getByRole("button", { name: "この時間で確定", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "おすすめの時間帯", exact: true })).toHaveCount(1);
});

test("saves a new title on the unlocked settings screen", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${EDIT_EVENT_ID}/edit?key=${EDIT_ORGANIZER_KEY}`));
  await expect(page.getByLabel("イベント名")).toHaveValue("[test] 設定を直す");

  // Act
  await page.getByLabel("イベント名").fill("[test] 設定を直した");
  await page.locator("#create-event-form").getByRole("button", { name: "この内容で保存", exact: true }).click();

  // Assert
  await expect(page.getByText("保存しました。共有リンクはそのままです。", { exact: true })).toBeVisible();
});

test("opens the maybe-off dialog and leaves the switch on", async ({ page }) => {
  // Arrange — a たぶん answer is what makes the dialog appear
  await page.goto(internal(`/e/${MAYBE_EVENT_ID}/edit?key=${MAYBE_ORGANIZER_KEY}`));

  // Act
  await page.getByRole("switch").click();

  // Assert
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("これまでの『たぶん』は残ります。新しく『たぶん』は付けられません。")).toBeVisible();
  await page.getByRole("button", { name: "キャンセル", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("switch")).toHaveAttribute("data-switch", "on");
});

test("removes one candidate after confirming the dialog", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${SLOT_EVENT_ID}/edit?key=${SLOT_ORGANIZER_KEY}`));
  const slots = page.locator("[data-candidate-slot]");
  await expect(slots).toHaveCount(2);

  // Act
  await slots.first().getByRole("button", { name: "外す", exact: true }).click();
  await page.locator("[data-confirm-remove]").click();

  // Assert
  await expect(slots).toHaveCount(1);
});

test("shows who is coming to a decided time", async ({ page }) => {
  // Arrange / Act — the fixture already has one attendance
  await page.goto(internal(`/e/${FIXED_EVENT_ID}/results?key=${FIXED_ORGANIZER_KEY}`));

  // Assert — attendance results, not the slot heatmap
  await expect(page.getByRole("heading", { name: "集計結果", exact: true })).toBeVisible();
  await expect(page.getByText("出欠の佐藤", { exact: true })).toBeVisible();
  await expect(page.getByText("まだいません", { exact: true }).first()).toBeVisible();
});

test("settings screen refuses a missing key and a wrong key", async ({ page }) => {
  // Act / Assert — the edit URL without the secret never opens the form
  await page.goto(internal(`/e/${EDIT_EVENT_ID}/edit`));
  await expect(page.getByText("結果を表示する権限がありません", { exact: true })).toBeVisible();
  await expect(page.getByLabel("イベント名")).toHaveCount(0);

  // Act / Assert — a guessed key is the same refusal
  await page.goto(internal(`/e/${EDIT_EVENT_ID}/edit?key=not-the-key`));
  await expect(page.getByText("結果を表示する権限がありません", { exact: true })).toBeVisible();
  await expect(page.getByLabel("イベント名")).toHaveCount(0);
});

test("copies the share link from the results page", async ({ page, context }) => {
  // Arrange
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(internal(`/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`));

  // Act
  await page.getByRole("button", { name: "コピー", exact: true }).first().click();

  // Assert
  await expect(page.getByText("コピーしました", { exact: true }).first()).toBeVisible();
});
