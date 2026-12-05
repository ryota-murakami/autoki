import {
  ANSWER_EVENT_ID,
  BASELINE_EVENT_ID,
  BASELINE_ORGANIZER_KEY,
  CONFIRMED_EVENT_ID,
  CONFIRMED_ORGANIZER_KEY,
  EDIT_EVENT_ID,
  EMPTY_EVENT_ID,
  EMPTY_ORGANIZER_KEY,
  FIXED_EVENT_ID,
  FIXED_ORGANIZER_KEY,
  MAYBE_EVENT_ID,
  MAYBE_ORGANIZER_KEY,
  SLOT_EVENT_ID,
  SLOT_ORGANIZER_KEY,
} from "../fixtures/baseline";
import { submitCreateForm } from "../schedule-flow";
import { FIXED_ISO } from "./clock";
import { expect, shoot, test } from "./shot";

/**
 * Open a page with the internal flag so the shot is not an analytics hit.
 *
 * @param path - Path plus query, without `internal`.
 * @returns URL to open.
 */
function internal(path: string): string {
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}internal=1`;
}

const createLocales = [
  {
    code: "ja",
    path: "/create",
    submit: "イベントを作成",
    titleError: "イベント名を入力してください",
    titleLabel: "イベント名",
    fixed: "日時を決めて出欠を聞く",
    addFixed: "別の日時を追加",
  },
  {
    code: "en",
    path: "/en/create",
    submit: "Create event",
    titleError: "Please enter an event title",
    titleLabel: "Event title",
    fixed: "Ask who can attend",
    addFixed: "Add another date",
  },
  {
    code: "ko",
    path: "/ko/create",
    submit: "이벤트 만들기",
    titleError: "이벤트 이름을 입력해 주세요",
    titleLabel: "이벤트 이름",
    fixed: "참석 여부 묻기",
    addFixed: "날짜 추가",
  },
] as const;

for (const locale of createLocales) {
  test(`create form is empty in ${locale.code}`, async ({ page, baseURL }) => {
    // Arrange / Act — ja-JP is the project locale, so the English form needs the saved choice
    if (locale.code === "en") {
      await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL }]);
    }
    await page.goto(internal(locale.path));

    // Assert
    await expect(page.getByLabel(locale.titleLabel)).toBeVisible();
    await shoot(page, `create-empty-${locale.code}`);
  });

  test(`create form shows a missing title in ${locale.code}`, async ({ page, baseURL }) => {
    // Arrange
    if (locale.code === "en") {
      await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL }]);
    }
    await page.goto(internal(locale.path));

    // Act
    await page.locator("#create-event-form").getByRole("button", { name: locale.submit, exact: true }).click();

    // Assert
    await expect(page.locator("#create-title-error")).toHaveText(locale.titleError);
    await shoot(page, `create-title-error-${locale.code}`);
  });

  test(`create form shows a decided time in ${locale.code}`, async ({ page, baseURL }) => {
    // Arrange
    if (locale.code === "en") {
      await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL }]);
    }
    await page.goto(internal(locale.path));

    // Act
    await page.getByRole("button", { name: locale.fixed }).click();

    // Assert
    await expect(page.getByRole("button", { name: locale.addFixed, exact: true })).toBeVisible();
    await shoot(page, `create-fixed-${locale.code}`);
  });
}

test("create form is mid input", async ({ page }) => {
  // Arrange
  await page.goto(internal("/create"));

  // Act
  await page.getByLabel("イベント名").fill("[test] 入力途中");

  // Assert
  await shoot(page, "create-typed-ja");
});

test("create form shows the timezone list", async ({ page }) => {
  // Arrange
  await page.goto(internal("/create"));

  // Act
  await page.getByRole("button", { name: "変更する", exact: true }).click();

  // Assert
  await expect(page.locator("#timezone")).toBeVisible();
  await shoot(page, "create-timezone-ja");
});

test("create form shows specific days", async ({ page }) => {
  // Arrange
  await page.goto(internal("/create"));

  // Act
  await page.getByRole("button", { name: "日付を個別に選択", exact: true }).click();

  // Assert
  await expect(page.getByText("出したい日をタップしてください。緑になった日が候補です。")).toBeVisible();
  await shoot(page, "create-specific-ja");
});

test("create form shows individual date-times", async ({ page }) => {
  // Arrange
  await page.goto(internal("/create"));

  // Act
  await page.getByRole("button", { name: "日時を個別に追加", exact: true }).click();

  // Assert
  await shoot(page, "create-datetimes-ja");
});

test("create form shows the date dialog", async ({ page }) => {
  // Arrange
  await page.goto(internal("/create"));

  // Act
  await page.getByLabel("開始日").click();

  // Assert
  await expect(page.getByRole("dialog")).toBeVisible();
  await shoot(page, "create-date-dialog-ja");
});

test("create form shows maybe turned off", async ({ page }) => {
  // Arrange
  await page.goto(internal("/create"));

  // Act
  await page.getByRole("switch").click();

  // Assert
  await expect(page.getByRole("switch")).toHaveAttribute("data-switch", "off");
  await shoot(page, "create-maybe-off-ja");
});

test("answer form is empty", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${ANSWER_EVENT_ID}`));

  // Assert
  await expect(page.getByLabel("表示名")).toBeVisible();
  await shoot(page, "answer-initial-ja");
});

test("answer form shows a name and a yes", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${ANSWER_EVENT_ID}`));

  // Act
  await page.getByLabel("表示名").fill("E2E画面");
  await page.locator("[data-answer-state='unanswered']").first().click();

  // Assert
  await expect(page.locator("[data-answer-state='yes']").first()).toBeVisible();
  await shoot(page, "answer-yes-ja");
});

test("answer form shows たぶん", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${ANSWER_EVENT_ID}`));

  // Act
  await page.locator("[data-answer-state='unanswered']").first().click();
  await page.locator("[data-answer-state='yes']").first().click();

  // Assert
  await expect(page.locator("[data-answer-state='maybe']").first()).toBeVisible();
  await shoot(page, "answer-maybe-ja");
});

test("answer form requires a name", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${ANSWER_EVENT_ID}`));

  // Act
  await page.locator("form").getByRole("button", { name: "回答を送信", exact: true }).click();

  // Assert
  await expect(page.getByText("表示名を入力してください", { exact: true })).toBeVisible();
  await shoot(page, "answer-name-error-ja");
});

test("answer form requires a slot", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${ANSWER_EVENT_ID}`));
  await page.getByLabel("表示名").fill("E2E画面");

  // Act
  await page.locator("form").getByRole("button", { name: "回答を送信", exact: true }).click();

  // Assert
  await expect(page.getByText("少なくとも1つの時間帯を選んでください", { exact: true })).toBeVisible();
  await shoot(page, "answer-slots-error-ja");
});

test("answer form shows the sent screen", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${ANSWER_EVENT_ID}`));
  await page.getByLabel("表示名").fill("E2E画面");
  await page.locator("[data-answer-state='unanswered']").first().click();

  // Act
  await page.locator("form").getByRole("button", { name: "回答を送信", exact: true }).click();

  // Assert
  await expect(page.getByRole("heading", { name: "回答を送信しました", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "無料で作る（登録不要・約1分）", exact: true })).toBeVisible();
  await shoot(page, "answer-sent-ja");
});

test("English answer form is empty", async ({ page, baseURL }) => {
  // Arrange / Act — ja-JP would follow /en/e into Japanese
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL }]);
  await page.goto(internal(`/en/e/${ANSWER_EVENT_ID}`));

  // Assert
  await expect(page.getByLabel("Display name")).toBeVisible();
  await shoot(page, "answer-initial-en");
});

test("Korean answer form is empty", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/ko/e/${ANSWER_EVENT_ID}`));

  // Assert
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await shoot(page, "answer-initial-ko");
});

test("results show the seeded answers", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`));

  // Assert
  await expect(page.getByRole("heading", { name: "集計結果", exact: true })).toBeVisible();
  await shoot(page, "results-baseline-ja");
});

test("results show an empty grid", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${EMPTY_EVENT_ID}/results?key=${EMPTY_ORGANIZER_KEY}`));

  // Assert
  await expect(page.getByText("まだ回答がありません。共有リンクを送って回答を集めましょう。")).toBeVisible();
  await shoot(page, "results-empty-ja");
});

test("results show a confirmed time", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${CONFIRMED_EVENT_ID}/results?key=${CONFIRMED_ORGANIZER_KEY}`));

  // Assert
  await expect(page.getByRole("button", { name: "確定を解除", exact: true })).toBeVisible();
  await shoot(page, "results-confirmed-ja");
});

test("results refuse a missing key", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${BASELINE_EVENT_ID}/results`));

  // Assert
  await expect(page.getByText("結果を表示する権限がありません", { exact: true })).toBeVisible();
  await shoot(page, "results-unauthorized-ja");
});

test("results miss an unknown event", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal("/e/missingEvent1/results?key=missing-key"));

  // Assert
  await expect(page.getByRole("heading", { name: "ページが見つかりません", exact: true })).toBeVisible();
  await shoot(page, "results-missing-ja");
});

test("English results show the seeded answers", async ({ page, baseURL }) => {
  // Arrange / Act
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL }]);
  await page.goto(internal(`/en/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`));

  // Assert
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();
  await shoot(page, "results-baseline-en");
});

test("Korean results show the seeded answers", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/ko/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`));

  // Assert
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await shoot(page, "results-baseline-ko");
});

test("edit screen asks before removing a candidate", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${SLOT_EVENT_ID}/edit?key=${SLOT_ORGANIZER_KEY}`));

  // Act — cancel keeps the fixture row for the other project
  await page.locator("[data-candidate-slot]").first().getByRole("button", { name: "外す", exact: true }).click();

  // Assert
  await expect(page.locator("[data-confirm-remove]")).toBeVisible();
  await shoot(page, "edit-remove-dialog-ja");
});

test("edit screen asks before turning maybe off", async ({ page }) => {
  // Arrange
  await page.goto(internal(`/e/${MAYBE_EVENT_ID}/edit?key=${MAYBE_ORGANIZER_KEY}`));

  // Act
  await page.getByRole("switch").click();

  // Assert
  await expect(page.getByRole("dialog")).toBeVisible();
  await shoot(page, "edit-maybe-dialog-ja");
});

test("demo shows a sample answer", async ({ page }) => {
  // Arrange
  await page.goto(internal("/demo"));
  await page.getByLabel("表示名").fill("E2E画面");
  await page.locator("[data-answer-state='unanswered']").first().click();

  // Act
  await page.locator("form").getByRole("button", { name: "回答を送信", exact: true }).click();

  // Assert
  await expect(page.getByText("E2E画面", { exact: true })).toBeVisible();
  await shoot(page, "demo-sent-ja");
});

test("meeting planner shows the frozen day", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal("/jisa/keisan?date=2026-11-15&tz=Asia/Tokyo,America/New_York"));

  // Assert
  await expect(page.getByLabel("都市 1")).toBeVisible();
  await shoot(page, "planner-ja");
});

test("Product Hunt welcome is on the home page", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal("/?ref=producthunt"));

  // Assert
  await expect(page.getByTestId("product-hunt-welcome")).toBeVisible();
  await shoot(page, "product-hunt-ja");
});

test("missing page shows not found", async ({ page, baseURL }) => {
  // Arrange / Act
  const response = await page.goto(internal("/this-page-is-missing"));

  // Assert
  expect(response?.status()).toBe(404);
  await shoot(page, "not-found-ja");

  // Act / Assert — the saved English choice keeps the unprefixed 404 in English
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL }]);
  const english = await page.goto(internal("/en/this-page-is-missing"));
  expect(english?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found", exact: true })).toBeVisible();
  await shoot(page, "not-found-en");

  const korean = await page.goto(internal("/ko/this-page-is-missing"));
  expect(korean?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "페이지를 찾을 수 없습니다", exact: true })).toBeVisible();
  await shoot(page, "not-found-ko");
});

test("create offers the event this browser just made", async ({ page }) => {
  // Arrange — the frozen clock keeps the created-day label stable
  const title = "[test] 前回の予定";
  await page.goto(internal("/create"));
  await page.locator("#title").fill(title);
  await submitCreateForm(page, "イベントを作成");
  await expect(page).toHaveURL((url) => /^\/ja\/e\/[^/]+\/created$/.test(url.pathname));

  // Act
  await page.goto(internal("/create"));

  // Assert
  await expect(page.getByRole("heading", { name: "前に作った予定から作る", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await shoot(page, "create-recent-ja");
});

test("results name who is coming to a decided time", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${FIXED_EVENT_ID}/results?key=${FIXED_ORGANIZER_KEY}`));

  // Assert
  await expect(page.getByText("出欠の佐藤", { exact: true })).toBeVisible();
  await shoot(page, "results-fixed-ja");
});

test("settings screen refuses a missing key", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal(`/e/${EDIT_EVENT_ID}/edit`));

  // Assert
  await expect(page.getByText("結果を表示する権限がありません", { exact: true })).toBeVisible();
  await shoot(page, "edit-unauthorized-ja");
});

test("English browser sees the language banner", async ({ browser }, testInfo) => {
  // Arrange — ja-JP is the project default, so this context opts into English
  const viewport = testInfo.project.use.viewport ?? { width: 1440, height: 900 };
  const context = await browser.newContext({
    locale: "en-US",
    timezoneId: "Asia/Tokyo",
    viewport,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(FIXED_ISO));
  try {
    // Act — `/` follows Accept-Language to /en. The Japanese guide stays and shows the hint.
    await page.goto("/jisa?internal=1");

    // Assert
    await expect(page).toHaveURL((url) => url.pathname === "/ja/jisa");
    await expect(page.getByTestId("english-version-banner")).toBeVisible();
    await shoot(page, "locale-banner-en");
  } finally {
    await context.close();
  }
});
