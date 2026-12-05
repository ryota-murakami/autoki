import { test } from "./fixtures/coverage";
import { createAnswerAndOpenResults, type ScheduleCopy } from "./schedule-flow";

const japanese: ScheduleCopy = {
  createPath: "/ja/create",
  submitLabel: "イベントを作成",
  lang: "ja",
  createdPathname: /^\/ja\/e\/[^/]+\/created$/,
  createdHeading: "イベントを作成しました",
  answerNameLabel: "表示名",
  answerSubmitLabel: "回答を送信",
  answerDoneLabel: "回答を送信しました",
  resultsHeading: "集計結果",
  guestLocale: "ja-JP",
  editLinkLabel: "設定を直す",
  editHeading: "設定の直し方",
  editPathname: /^\/ja\/e\/[^/]+\/edit$/,
};

const english: ScheduleCopy = {
  createPath: "/create",
  submitLabel: "Create event",
  lang: "en",
  createdPathname: /^\/e\/[^/]+\/created$/,
  createdHeading: "Event created",
  answerNameLabel: "Display name",
  answerSubmitLabel: "Submit availability",
  answerDoneLabel: "Availability submitted",
  resultsHeading: "Results",
  guestLocale: "en-US",
  editLinkLabel: "Edit settings",
  editHeading: "How to fix settings",
  editPathname: /^\/e\/[^/]+\/edit$/,
};

test("shows the participant's yes on the organizer results page", async ({ page, browser }) => {
  // Arrange
  const title = `[test] 週次 ${Date.now()}`;
  const participantName = "E2E田中";

  // Act / Assert — create, answer in a second browser, then open the organizer URL
  await createAnswerAndOpenResults(page, browser, japanese, title, participantName);
});

test.describe("English create", () => {
  test.use({ locale: "en-US", extraHTTPHeaders: { "Accept-Language": "en" } });

test("shows the participant's yes on the English organizer results page", async ({ page, browser }) => {
  // Arrange
  const title = `[test] weekly ${Date.now()}`;
  const participantName = "E2E Alex";

  // Act / Assert
  await createAnswerAndOpenResults(page, browser, english, title, participantName);
});
});
