import type { Browser, Page } from "@playwright/test";
import { expect, test } from "./fixtures/coverage";
import { flushTracked, trackPage } from "./fixtures/coverage";
import { submitCreateForm, withInternalFlag } from "./schedule-flow";

type AnswerDoneCopy = {
  createPath: string;
  submitLabel: string;
  lang: "ja" | "en" | "ko";
  createdPathname: RegExp;
  answerNameLabel: string;
  answerSubmitLabel: string;
  answerDoneLabel: string;
  createLinkLabel: string;
  editLabel: string;
  quickStart: string;
  resultsHeading: string;
  copiedWelcome: string;
  guestLocale: "ja-JP" | "en-US" | "ko-KR";
};

const japanese: AnswerDoneCopy = {
  createPath: "/create",
  submitLabel: "イベントを作成",
  lang: "ja",
  createdPathname: /^\/e\/[^/]+\/created$/,
  answerNameLabel: "表示名",
  answerSubmitLabel: "回答を送信",
  answerDoneLabel: "回答を送信しました",
  createLinkLabel: "無料で作る（登録不要・約1分）",
  editLabel: "回答済み・変更する",
  quickStart: "用途から始める",
  resultsHeading: "おすすめの時間帯",
  copiedWelcome: "回答した集まりの設定をコピーしました。タイトルも日時も、好きに変えられます。",
  guestLocale: "ja-JP",
};

const english: AnswerDoneCopy = {
  createPath: "/en/create",
  submitLabel: "Create event",
  lang: "en",
  createdPathname: /^\/en\/e\/[^/]+\/created$/,
  answerNameLabel: "Display name",
  answerSubmitLabel: "Submit availability",
  answerDoneLabel: "Availability submitted",
  createLinkLabel: "Create one free — no sign-up, ~1 min",
  editLabel: "Answered · edit",
  quickStart: "Start from a use case",
  resultsHeading: "Best times",
  copiedWelcome: "Settings were copied from the event you answered. Change anything you like.",
  guestLocale: "en-US",
};

const korean: AnswerDoneCopy = {
  createPath: "/ko/create",
  submitLabel: "이벤트 만들기",
  lang: "ko",
  createdPathname: /^\/ko\/e\/[^/]+\/created$/,
  answerNameLabel: "이름",
  answerSubmitLabel: "답변 보내기",
  answerDoneLabel: "답변을 보냈습니다",
  createLinkLabel: "무료로 만들기 (가입 없음·약 1분)",
  editLabel: "답변함 · 수정",
  quickStart: "용도부터 시작",
  resultsHeading: "가장 많이 겹치는 시간",
  copiedWelcome: "답했던 이벤트의 설정을 가져왔습니다. 원하는 대로 고치세요.",
  guestLocale: "ko-KR",
};

/**
 * The seasonal chips and the edit button are on screen at 390×844.
 *
 * Called the moment an answer is saved, before anyone scrolls. Every chip
 * uses the page locale's `/create` path and `?template=`. The edit button
 * stays above the chips.
 */
async function expectChipsOnScreen(
  guestPage: Page,
  copy: { createPath: string; editLabel: string; quickStart: string },
): Promise<void> {
  const chips = guestPage.locator("[data-cta-placement='answer_done_template']");
  const chipCount = await chips.count();
  expect(chipCount).toBeGreaterThanOrEqual(4);
  expect(chipCount).toBeLessThanOrEqual(6);
  await expect(guestPage.getByText(copy.quickStart, { exact: true })).toBeVisible();
  const edit = guestPage.getByRole("button", { name: copy.editLabel, exact: true });
  await expect(edit).toBeInViewport({ ratio: 1 });
  const editBox = await edit.boundingBox();
  for (let index = 0; index < chipCount; index += 1) {
    const chip = chips.nth(index);
    await expect(chip).toBeInViewport({ ratio: 1 });
    const href = await chip.getAttribute("href");
    const template = await chip.getAttribute("data-template");
    expect(template).toMatch(/^[a-z0-9-]+$/);
    expect(href?.startsWith(`${copy.createPath}?`)).toBe(true);
    expect(href).toContain(`template=${template}`);
  }
  const firstBox = await chips.first().boundingBox();
  if (!editBox || !firstBox) throw new Error("edit button or chip has no box");
  expect(editBox.y).toBeLessThan(firstBox.y);
}

/**
 * Create an event, answer five times on a phone, and open a create link.
 *
 * Regression for the post-answer host prompt: at 390×844 the create link
 * and every seasonal chip are fully inside the viewport, above the
 * recommended times. `chip` records `answer_done_template` and opens
 * `?template=` instead of the generic button.
 */
async function answerAndOpenCreate(
  page: Page,
  browser: Browser,
  copy: AnswerDoneCopy,
  title: string,
  follow: "create" | "chip" = "create",
): Promise<void> {
  await page.goto(`${copy.createPath}?internal=1`);
  await expect(page.locator("#title").locator("visible=true").first()).toBeVisible();
  await page.locator("#title").locator("visible=true").first().fill(title);
  await submitCreateForm(page, copy.submitLabel);
  await expect(page).toHaveURL((url) => copy.createdPathname.test(url.pathname));

  const shareUrl = await page.locator("input[readonly]").first().inputValue();
  const eventId = new URL(shareUrl).pathname.split("/").pop() ?? "";
  expect(eventId).toMatch(/^[A-Za-z0-9_-]+$/);

  const guest = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: "Asia/Tokyo",
    locale: copy.guestLocale,
    isMobile: true,
    hasTouch: true,
  });
  try {
    const guestPage = await guest.newPage();
    await trackPage(guestPage);
    await guestPage.goto(withInternalFlag(shareUrl));
    await guestPage.getByLabel(copy.answerNameLabel).fill("E2E回答者");
    // Five yeses make five recommended times, which used to push the link down.
    for (let index = 0; index < 5; index += 1) {
      await guestPage.locator("[data-answer-state='unanswered']").first().click();
    }
    await expect(guestPage.locator("[data-answer-state='yes']")).toHaveCount(5);
    await guestPage.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await guestPage.getByRole("button", { name: copy.answerSubmitLabel, exact: true }).click();

    await expect(
      guestPage.getByRole("heading", { name: copy.answerDoneLabel, exact: true }),
    ).toBeVisible();
    const createLink = guestPage.getByRole("link", { name: copy.createLinkLabel, exact: true });
    await expect(createLink).toBeVisible();
    await expect(createLink).toBeInViewport({ ratio: 1 });
    await expect(guestPage.locator("[data-cta-placement='participant_cta']")).toHaveCount(0);
    await expect(guestPage.locator("[data-cta-placement='answer_done_create']")).toHaveCount(1);
    await expectChipsOnScreen(guestPage, copy);

    const results = guestPage.getByRole("heading", { name: copy.resultsHeading, exact: true });
    await expect(results).toBeVisible();
    const chips = guestPage.locator("[data-cta-placement='answer_done_template']");
    const createBox = await createLink.boundingBox();
    const resultsBox = await results.boundingBox();
    const lastChipBox = await chips.last().boundingBox();
    if (!createBox || !resultsBox || !lastChipBox) {
      throw new Error("create link, chip, or results heading has no box");
    }
    expect(lastChipBox.y).toBeLessThan(createBox.y);
    expect(createBox.y + createBox.height).toBeLessThanOrEqual(844);
    expect(createBox.y).toBeLessThan(resultsBox.y);

    // The generic button stays the default. A chip click is the seasonal path.
    if (follow === "chip") {
      const template = await chips.first().getAttribute("data-template");
      const recorded = guestPage.waitForRequest((request) => {
        if (request.method() !== "POST" || !request.url().includes("/api/analytics")) return false;
        try {
          const body = request.postDataJSON() as {
            type?: string;
            metadata?: { placement?: string };
          };
          return body.type === "cta_click" && body.metadata?.placement === "answer_done_template";
        } catch {
          return false;
        }
      });
      await chips.first().click();
      const request = await recorded;
      const body = request.postDataJSON() as {
        metadata?: { template?: string; eventId?: string; placement?: string };
      };
      expect(body.metadata?.placement).toBe("answer_done_template");
      expect(body.metadata?.template).toBe(template);
      expect(body.metadata?.eventId).toBe(eventId);
      await expect(guestPage).toHaveURL((url) => {
        return (
          url.pathname === copy.createPath &&
          url.searchParams.get("template") === template &&
          url.searchParams.get("internal") === "1"
        );
      });
      await expect(guestPage.locator("html")).toHaveAttribute("lang", copy.lang);
      await expect(guestPage.locator("#title").locator("visible=true").first()).not.toHaveValue("");
      return;
    }

    await createLink.click();
    await expect(guestPage).toHaveURL((url) => {
      return (
        url.pathname === copy.createPath &&
        url.searchParams.get("utm_source") === "event" &&
        url.searchParams.get("utm_medium") === "answer_done" &&
        url.searchParams.get("from") === eventId
      );
    });
    await expect(guestPage.locator("html")).toHaveAttribute("lang", copy.lang);
    await expect(guestPage.getByText(copy.copiedWelcome, { exact: true })).toBeVisible();
  } finally {
    await flushTracked(test.info());
    await guest.close();
  }
}

test("shows a create link on screen after a Japanese answer and opens /create", async ({
  page,
  browser,
}) => {
  // Arrange
  const title = `[test] 回答後 ${Date.now()}`;

  // Act / Assert
  await answerAndOpenCreate(page, browser, japanese, title);
});

test("shows a create link on screen after an English answer and opens /en/create", async ({
  page,
  browser,
}) => {
  // Arrange
  const title = `[test] after answer ${Date.now()}`;

  // Act / Assert
  await answerAndOpenCreate(page, browser, english, title);
});

test("shows a create link on screen after a Korean answer and opens /ko/create", async ({
  page,
  browser,
}) => {
  // Arrange
  const title = `[test] 답변 후 ${Date.now()}`;

  // Act / Assert
  await answerAndOpenCreate(page, browser, korean, title);
});

test("opens a prefilled Japanese create form from an answer-done use-case chip", async ({
  page,
  browser,
}) => {
  // Arrange
  const title = `[test] 回答後チップ ${Date.now()}`;

  // Act / Assert — placement answer_done_template, metadata.template is the occasion id
  await answerAndOpenCreate(page, browser, japanese, title, "chip");
});

type AttendanceCopy = {
  createPath: string;
  submitLabel: string;
  lang: "ja" | "en" | "ko";
  createdPathname: RegExp;
  intentName: RegExp;
  answerNameLabel: string;
  attendLabel: string;
  answerSubmitLabel: string;
  answerDoneLabel: string;
  createLinkLabel: string;
  editLabel: string;
  quickStart: string;
  copiedWelcome: string;
  guestLocale: "ja-JP" | "en-US" | "ko-KR";
};

const japaneseAttendance: AttendanceCopy = {
  createPath: "/create",
  submitLabel: "イベントを作成",
  lang: "ja",
  createdPathname: /^\/e\/[^/]+\/created$/,
  intentName: /日時を決めて出欠を聞く/,
  answerNameLabel: "表示名",
  attendLabel: "参加",
  answerSubmitLabel: "出欠を送る",
  answerDoneLabel: "回答を送信しました",
  createLinkLabel: "無料で作る（登録不要・約1分）",
  editLabel: "回答済み・変更する",
  quickStart: "用途から始める",
  copiedWelcome: "回答した集まりの設定をコピーしました。タイトルも日時も、好きに変えられます。",
  guestLocale: "ja-JP",
};

const englishAttendance: AttendanceCopy = {
  createPath: "/en/create",
  submitLabel: "Create event",
  lang: "en",
  createdPathname: /^\/en\/e\/[^/]+\/created$/,
  intentName: /Ask who can attend/,
  answerNameLabel: "Display name",
  attendLabel: "Going",
  answerSubmitLabel: "Send attendance",
  answerDoneLabel: "Availability submitted",
  createLinkLabel: "Create one free — no sign-up, ~1 min",
  editLabel: "Answered · edit",
  quickStart: "Start from a use case",
  copiedWelcome: "Settings were copied from the event you answered. Change anything you like.",
  guestLocale: "en-US",
};

const koreanAttendance: AttendanceCopy = {
  createPath: "/ko/create",
  submitLabel: "이벤트 만들기",
  lang: "ko",
  createdPathname: /^\/ko\/e\/[^/]+\/created$/,
  intentName: /참석 여부 묻기/,
  answerNameLabel: "이름",
  attendLabel: "참석",
  answerSubmitLabel: "참석 여부 보내기",
  answerDoneLabel: "답변을 보냈습니다",
  createLinkLabel: "무료로 만들기 (가입 없음·약 1분)",
  editLabel: "답변함 · 수정",
  quickStart: "용도부터 시작",
  copiedWelcome: "답했던 이벤트의 설정을 가져왔습니다. 원하는 대로 고치세요.",
  guestLocale: "ko-KR",
};

/**
 * Create an attendance event, answer on a 390×844 phone, and open the create link.
 *
 * Regression: right after 出欠 is sent, the free-create link is fully inside
 * the viewport, under the thank-you and above the person's own result and
 * the calendar actions.
 */
async function answerAttendanceAndOpenCreate(
  page: Page,
  browser: Browser,
  copy: AttendanceCopy,
  title: string,
): Promise<void> {
  await page.goto(`${copy.createPath}?internal=1`);
  await expect(page.locator("#title").locator("visible=true").first()).toBeVisible();
  await page.locator("#title").locator("visible=true").first().fill(title);
  const intent = page.getByRole("button", { name: copy.intentName });
  await intent.click();
  await expect(intent).toHaveAttribute("aria-pressed", "true");
  await submitCreateForm(page, copy.submitLabel);
  await expect(page).toHaveURL((url) => copy.createdPathname.test(url.pathname));

  const shareUrl = await page.locator("input[readonly]").first().inputValue();
  const eventId = new URL(shareUrl).pathname.split("/").pop() ?? "";
  expect(eventId).toMatch(/^[A-Za-z0-9_-]+$/);

  const guest = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: "Asia/Tokyo",
    locale: copy.guestLocale,
    isMobile: true,
    hasTouch: true,
  });
  try {
    const guestPage = await guest.newPage();
    await trackPage(guestPage);
    await guestPage.goto(withInternalFlag(shareUrl));
    await guestPage.getByRole("button", { name: copy.attendLabel, exact: true }).click();
    await guestPage.getByLabel(copy.answerNameLabel).fill("E2E回答者");
    await guestPage.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await guestPage.getByRole("button", { name: copy.answerSubmitLabel, exact: true }).click();

    await expect(
      guestPage.getByRole("heading", { name: copy.answerDoneLabel, exact: true }),
    ).toBeVisible();
    const createLink = guestPage.getByRole("link", { name: copy.createLinkLabel, exact: true });
    await expect(createLink).toBeVisible();
    await expect(createLink).toBeInViewport({ ratio: 1 });
    await expect(guestPage.locator("[data-cta-placement='participant_cta']")).toHaveCount(0);
    await expect(guestPage.locator("[data-cta-placement='answer_done_create']")).toHaveCount(1);
    await expectChipsOnScreen(guestPage, copy);

    const thanks = guestPage.getByRole("heading", { name: copy.answerDoneLabel, exact: true });
    const lastChip = guestPage.locator("[data-cta-placement='answer_done_template']").last();
    const own = guestPage.locator("[data-own-attendance]");
    const calendar = guestPage.locator("[data-calendar='google']");
    await expect(own).toBeVisible();
    await expect(calendar).toBeVisible();
    const createBox = await createLink.boundingBox();
    const thanksBox = await thanks.boundingBox();
    const ownBox = await own.boundingBox();
    const calendarBox = await calendar.boundingBox();
    const lastChipBox = await lastChip.boundingBox();
    if (!createBox || !thanksBox || !ownBox || !calendarBox || !lastChipBox) {
      throw new Error("create link, thank-you, chip, attendance, or calendar has no box");
    }
    expect(lastChipBox.y).toBeLessThan(createBox.y);
    expect(createBox.y).toBeGreaterThan(thanksBox.y);
    expect(createBox.y + createBox.height).toBeLessThanOrEqual(844);
    expect(createBox.y).toBeLessThan(ownBox.y);
    expect(createBox.y).toBeLessThan(calendarBox.y);

    await createLink.click();
    await expect(guestPage).toHaveURL((url) => {
      return (
        url.pathname === copy.createPath &&
        url.searchParams.get("utm_source") === "event" &&
        url.searchParams.get("utm_medium") === "answer_done" &&
        url.searchParams.get("from") === eventId &&
        url.searchParams.get("internal") === "1"
      );
    });
    await expect(guestPage.locator("html")).toHaveAttribute("lang", copy.lang);
    await expect(guestPage.getByText(copy.copiedWelcome, { exact: true })).toBeVisible();
  } finally {
    await flushTracked(test.info());
    await guest.close();
  }
}

test("keeps the free-create link on screen at 390x844 right after a Japanese attendance answer", async ({
  page,
  browser,
}) => {
  // Arrange
  const title = `[test] 出欠 ${Date.now()}`;

  // Act / Assert
  await answerAttendanceAndOpenCreate(page, browser, japaneseAttendance, title);
});

test("keeps the free-create link on screen at 390x844 right after an English attendance answer", async ({
  page,
  browser,
}) => {
  // Arrange
  const title = `[test] attendance ${Date.now()}`;

  // Act / Assert
  await answerAttendanceAndOpenCreate(page, browser, englishAttendance, title);
});

test("keeps the free-create link on screen at 390x844 right after a Korean attendance answer", async ({
  page,
  browser,
}) => {
  // Arrange
  const title = `[test] 참석 ${Date.now()}`;

  // Act / Assert
  await answerAttendanceAndOpenCreate(page, browser, koreanAttendance, title);
});
