import { expect, test, type Browser, type Page } from "@playwright/test";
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
  resultsHeading: "가장 많이 겹치는 시간",
  copiedWelcome: "답했던 이벤트의 설정을 가져왔습니다. 원하는 대로 고치세요.",
  guestLocale: "ko-KR",
};

/**
 * Create an event, answer five times on a phone, and open the create link.
 *
 * The answer page is 390px wide. The create link has to be fully on screen
 * after submit, above the recommended times, and the next URL has to keep
 * this locale.
 */
async function answerAndOpenCreate(
  page: Page,
  browser: Browser,
  copy: AnswerDoneCopy,
  title: string,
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

    const results = guestPage.getByRole("heading", { name: copy.resultsHeading, exact: true });
    await expect(results).toBeVisible();
    const createBox = await createLink.boundingBox();
    const resultsBox = await results.boundingBox();
    if (!createBox || !resultsBox) throw new Error("create link or results heading has no box");
    expect(createBox.y + createBox.height).toBeLessThanOrEqual(844);
    expect(createBox.y).toBeLessThan(resultsBox.y);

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
