import { expect, test } from "./fixtures/coverage";
import { expectLocaleSteady, installStayClock, workerOrigin } from "./locale-stay";
import { createAnswerAndOpenResults, type ScheduleCopy } from "./schedule-flow";

const japanese: ScheduleCopy = {
  createPath: "/create",
  submitLabel: "イベントを作成",
  lang: "ja",
  createdPathname: /^\/e\/[^/]+\/created$/,
  createdHeading: "イベントを作成しました",
  answerNameLabel: "表示名",
  answerSubmitLabel: "回答を送信",
  answerDoneLabel: "回答を送信しました",
  resultsHeading: "集計結果",
  guestLocale: "ja-JP",
  editLinkLabel: "設定を直す",
  editHeading: "設定の直し方",
  editPathname: /^\/e\/[^/]+\/edit$/,
};

const english: ScheduleCopy = {
  createPath: "/en/create",
  submitLabel: "Create event",
  lang: "en",
  createdPathname: /^\/en\/e\/[^/]+\/created$/,
  createdHeading: "Event created",
  answerNameLabel: "Display name",
  answerSubmitLabel: "Submit availability",
  answerDoneLabel: "Availability submitted",
  resultsHeading: "Results",
  guestLocale: "en-US",
  editLinkLabel: "Edit settings",
  editHeading: "How to fix settings",
  editPathname: /^\/en\/e\/[^/]+\/edit$/,
};

const korean: ScheduleCopy = {
  createPath: "/ko/create",
  submitLabel: "이벤트 만들기",
  lang: "ko",
  createdPathname: /^\/ko\/e\/[^/]+\/created$/,
  createdHeading: "이벤트를 만들었습니다",
  answerNameLabel: "이름",
  answerSubmitLabel: "답변 보내기",
  answerDoneLabel: "답변을 보냈습니다",
  resultsHeading: "결과",
  guestLocale: "ko-KR",
  editLinkLabel: "설정 수정",
  editHeading: "설정을 고치는 방법",
  editPathname: /^\/ko\/e\/[^/]+\/edit$/,
};

const browsers = [
  {
    id: "ja",
    locale: "ja-JP",
    header: "ja-JP,ja;q=0.9",
    home: "/",
    lang: "ja",
    createLink: "イベントを作成",
    copy: japanese,
  },
  {
    id: "en",
    locale: "en-US",
    header: "en-US,en;q=0.9",
    home: "/en",
    lang: "en",
    createLink: "Create event",
    copy: english,
  },
  {
    id: "ko",
    locale: "ko-KR",
    header: "ko-KR,ko;q=0.9",
    home: "/ko",
    lang: "ko",
    createLink: "이벤트 만들기",
    copy: korean,
  },
  {
    id: "fr",
    locale: "fr-FR",
    header: "fr-FR,fr;q=0.9",
    home: "/en",
    lang: "en",
    createLink: "Create event",
    copy: english,
  },
  {
    id: "zh",
    locale: "zh-CN",
    header: "zh-CN,zh;q=0.9",
    home: "/en",
    lang: "en",
    createLink: "Create event",
    copy: english,
  },
  {
    id: "de",
    locale: "de-DE",
    header: "de-DE,de;q=0.9",
    home: "/en",
    lang: "en",
    createLink: "Create event",
    copy: english,
  },
] as const;

for (const browserLanguage of browsers) {
  test.describe(`Accept-Language ${browserLanguage.id}`, () => {
    test.use({
      locale: browserLanguage.locale,
      extraHTTPHeaders: { "Accept-Language": browserLanguage.header },
    });

    test(`opens ${browserLanguage.home} and keeps that language through create, answer, results, and edit`, async ({
      page,
      browser,
      baseURL,
    }) => {
      // Arrange / Act — a first arrival at / follows Accept-Language, then the header create link
      await installStayClock(page);
      const origin = workerOrigin(baseURL);
      await page.goto("/?internal=1");

      // Assert — 3s of page time does not rewrite the address, and the redirect did not set a cookie
      await expectLocaleSteady(page, browserLanguage.home, browserLanguage.lang, origin);
      const cookies = await page.context().cookies();
      expect(cookies.some((cookie) => cookie.name === "NEXT_LOCALE")).toBe(false);

      // Act — soft navigation into the form
      await page.locator("header").getByRole("link", { name: browserLanguage.createLink, exact: true }).click();
      await expectLocaleSteady(page, browserLanguage.copy.createPath, browserLanguage.lang, origin);

      const title = `[test] ${browserLanguage.id} ${Date.now()}`;
      const participantName = `E2E ${browserLanguage.id}`;
      await createAnswerAndOpenResults(page, browser, browserLanguage.copy, title, participantName);
    });
  });
}

test.describe("saved language disagrees with the browser", () => {
  test.use({
    locale: "ja-JP",
    extraHTTPHeaders: { "Accept-Language": "ja-JP,ja;q=0.9" },
  });

  test("a Japanese browser with a saved Korean choice opens /ko and still leaves /create in Japanese", async ({
    page,
    baseURL,
  }) => {
    // Arrange — cookie on this worker's port, not the shard's worker-0 port
    await installStayClock(page);
    await page.context().addCookies([
      { name: "NEXT_LOCALE", value: "ko", url: workerOrigin(baseURL) },
    ]);

    // Act
    await page.goto("/?internal=1");

    // Assert — saved ko wins at /, then each typed URL keeps its own language
    const origin = workerOrigin(baseURL);
    await expectLocaleSteady(page, "/ko", "ko", origin);
    await page.goto("/create?internal=1");
    await expectLocaleSteady(page, "/create", "ja", origin);
    await page.goto("/en/create?internal=1");
    await expectLocaleSteady(page, "/en/create", "en", origin);
  });
});

test.describe("English browser with a saved Japanese choice", () => {
  test.use({
    locale: "en-US",
    extraHTTPHeaders: { "Accept-Language": "en-US,en;q=0.9" },
  });

  test("opens / in Japanese and does not follow the browser on the next arrival", async ({
    page,
    baseURL,
  }) => {
    // Arrange
    await installStayClock(page);
    await page.context().addCookies([
      { name: "NEXT_LOCALE", value: "ja", url: workerOrigin(baseURL) },
    ]);

    // Act
    await page.goto("/?internal=1");

    // Assert — saved ja beats the English browser, including after reload and 3s
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await page.reload();
    await expectLocaleSteady(page, "/", "ja", workerOrigin(baseURL));
  });
});
