import { expect, test, type Browser, type Page } from "@playwright/test";
import { flushTracked, trackPage } from "./fixtures/coverage";

export type ScheduleCopy = {
  /** Path of the create form, including the locale prefix. */
  createPath: string;
  /** Button that posts the create form. */
  submitLabel: string;
  /** `lang` on the created page. */
  lang: "ja" | "en" | "ko";
  /** Full pathname of the created page. Anchored so `/ko/e/` does not match `/e/`. */
  createdPathname: RegExp;
  /** Heading on the created page. */
  createdHeading: string;
  /** Name field on the answer screen. */
  answerNameLabel: string;
  /** Button that posts the answer. */
  answerSubmitLabel: string;
  /** Heading after the answer is stored. */
  answerDoneLabel: string;
  /** Heading on the organizer results page. */
  resultsHeading: string;
  /** Browser language for the guest context. */
  guestLocale: "ja-JP" | "en-US" | "ko-KR";
  /** Results-page link that opens the organizer edit form. */
  editLinkLabel: string;
  /** Guide title on the edit page. */
  editHeading: string;
  /** Pathname of the edit page. */
  editPathname: RegExp;
};

/**
 * Add `internal=1` so analytics for this visit stay out of the human totals.
 *
 * The created page and the answer screen call this before navigation.
 * {@link isInternalTraffic} treats the query as internal even before the cookie lands.
 *
 * @param href - Absolute URL from a readonly field, or a path.
 * @returns The same URL with `internal=1`.
 * @example
 * ```ts
 * withInternalFlag("http://127.0.0.1:43123/e/abc?s=copy");
 * ```
 */
export function withInternalFlag(href: string): string {
  const url = new URL(href);
  url.searchParams.set("internal", "1");
  return url.toString();
}

/**
 * Click the create submit control that is actually on screen.
 *
 * {@link CreateEventForm} renders a second submit in a fixed bar once the
 * in-flow button scrolls away. The bar is later in the DOM and is the one
 * a person can press. Tests call this after the title is filled.
 *
 * @param page - Organizer page sitting on the create form.
 * @param submitLabel - Visible label, such as `イベントを作成`.
 */
export async function submitCreateForm(page: Page, submitLabel: string): Promise<void> {
  const buttons = page.getByRole("button", { name: submitLabel, exact: true });
  const count = await buttons.count();
  // One button while the form submit is on screen. Two means the fixed bar is showing.
  const target = count > 1 ? buttons.last() : buttons.first();
  await target.click();
}

/**
 * Create an event, answer it from a second browser, and open the organizer results URL.
 *
 * The Japanese and English specs call this. The title must already start with
 * `[test]` so {@link isTestEventTitle} keeps the row out of analytics totals.
 * The guest context does not share cookies with the organizer.
 *
 * @param page - Organizer page. Its context is the one that created the event.
 * @param browser - Playwright browser used to open the guest context.
 * @param copy - Labels and the created-page path for this locale.
 * @param title - Event title. Must start with `[test]`.
 * @param participantName - Name the guest types and the results table must show.
 */
export async function createAnswerAndOpenResults(
  page: Page,
  browser: Browser,
  copy: ScheduleCopy,
  title: string,
  participantName: string,
): Promise<void> {
  await page.goto(`${copy.createPath}?internal=1`);
  await expect(page.locator("#title")).toBeVisible();
  await expect(page.locator("[data-create-candidate-ready]")).toBeVisible();
  await page.locator("#title").fill(title);
  await submitCreateForm(page, copy.submitLabel);

  await expect(page).toHaveURL((url) => copy.createdPathname.test(url.pathname));
  await expect(page.locator("html")).toHaveAttribute("lang", copy.lang);
  await expect(page.getByRole("heading", { name: copy.createdHeading, exact: true })).toBeVisible();

  const share = page.locator("[data-share-url]").first();
  const results = page.locator("[data-results-url]");
  await expect(share).toContainText(/^https?:\/\//);
  await expect(results).toContainText(/\/results\?key=/);
  await expect(results).toHaveClass(/break-all/);
  await expect(page.locator("[data-invite-url]")).toHaveClass(/break-all/);
  await expect(share).toHaveClass(/break-all/);
  const inviteBox = await page.locator("[data-invite-url]").boundingBox();
  const resultsBox = await results.boundingBox();
  const editBox = await page.getByRole("link", { name: copy.editLinkLabel, exact: true }).boundingBox();
  expect(inviteBox).not.toBeNull();
  expect(resultsBox).not.toBeNull();
  expect(editBox).not.toBeNull();
  expect(inviteBox!.y).toBeLessThan(resultsBox!.y);
  expect(resultsBox!.y).toBeLessThan(editBox!.y);
  const shareUrl = ((await share.textContent()) ?? "").replace(/\s+/g, "");
  const resultsUrl = ((await results.textContent()) ?? "").replace(/\s+/g, "");

  const guest = await browser.newContext({
    timezoneId: "Asia/Tokyo",
    locale: copy.guestLocale,
  });
  let guestPage: Page | undefined;
  try {
    guestPage = await guest.newPage();
    await trackPage(guestPage);
    await guestPage.goto(withInternalFlag(shareUrl));
    await guestPage.getByLabel(copy.answerNameLabel).fill(participantName);
    const cell = guestPage.locator("[data-answer-state='unanswered']").first();
    await cell.click();
    await expect(guestPage.locator("[data-answer-state='yes']").first()).toBeVisible();
    await guestPage.getByRole("button", { name: copy.answerSubmitLabel, exact: true }).click();
    await expect(
      guestPage.getByRole("heading", { name: copy.answerDoneLabel, exact: true }),
    ).toBeVisible();
  } finally {
    // The organizer page stays tracked. Only the guest is about to close.
    if (guestPage) await flushTracked(test.info(), guestPage);
    await guest.close();
  }

  await page.goto(withInternalFlag(resultsUrl));
  await expect(page.getByRole("heading", { name: copy.resultsHeading, exact: true })).toBeVisible();
  const row = page.getByRole("row").filter({
    has: page.getByText(participantName, { exact: true }),
  });
  await expect(row).toBeVisible();
  await expect(row.locator("[data-answer-state='yes']").first()).toBeVisible();

  await page.getByRole("link", { name: copy.editLinkLabel, exact: true }).click();
  await expect(page).toHaveURL((url) => copy.editPathname.test(url.pathname));
  await expect(page.locator("html")).toHaveAttribute("lang", copy.lang);
  await expect(page.getByText(copy.editHeading, { exact: true })).toBeVisible();
  const guide = page.locator("section").filter({
    has: page.getByRole("heading", { name: copy.editHeading, exact: true }),
  });
  await expect(guide.locator("li")).toHaveCount(2);
  const banned =
    copy.lang === "ja"
      ? "まだ回答がなければ"
      : copy.lang === "en"
        ? "With no answers yet"
        : "아직 답이 없으면";
  await expect(guide).not.toContainText(banned);
}
