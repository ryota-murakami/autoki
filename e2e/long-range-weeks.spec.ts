import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures/coverage";

const LONG = {
  title: "[test] 100日 週送り",
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range" as const,
  rangeStart: "2026-12-11",
  rangeEnd: "2027-03-20",
  timeStartMinutes: 7 * 60,
  timeEndMinutes: 24 * 60,
  slotDurationMinutes: 60,
};

const TWO_WEEKS = {
  ...LONG,
  title: "[test] 14日 週送りなし",
  rangeStart: "2027-01-01",
  rangeEnd: "2027-01-14",
};

/**
 * POST JSON as one client address so the suite's other creates do not share a bucket.
 *
 * @param body - Create payload.
 * @param ip - Distinct address for this call.
 * @returns Playwright request options.
 */
function post(body: unknown, ip: string) {
  return {
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    data: body,
  };
}

/**
 * True when the closed week select clips its date at the current viewport.
 *
 * A native select's scrollWidth stays equal to the box, so this measures the
 * option text itself and the room left after padding and the dropdown arrow.
 *
 * @param page - Page already showing `[data-week-jump]`.
 * @returns Whether the selected date is wider than the control.
 */
async function weekJumpClips(page: Page): Promise<boolean> {
  return page.locator("[data-week-jump]").evaluate((el: HTMLElement) => {
    const select = el as HTMLSelectElement;
    const text = select.selectedOptions[0]?.textContent ?? "";
    const probe = document.createElement("span");
    probe.textContent = text;
    const style = getComputedStyle(select);
    probe.style.font = style.font;
    probe.style.position = "absolute";
    probe.style.visibility = "hidden";
    probe.style.whiteSpace = "nowrap";
    document.body.appendChild(probe);
    const textWidth = probe.getBoundingClientRect().width;
    probe.remove();
    const pad = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
    return textWidth + pad + 24 > select.clientWidth;
  });
}

test("pages a 100-day answer grid by week and leaves 14 days as one table", async ({
  page,
  request,
}) => {
  // Arrange
  const created = await request.post("/api/events?internal=1", post(LONG, "203.0.113.80"));
  expect(created.status()).toBe(200);
  const long = (await created.json()) as { id: string; organizerKey: string; slotCount: number };
  expect(long.slotCount).toBe(1700);
  const short = await request.post("/api/events?internal=1", post(TWO_WEEKS, "203.0.113.81"));
  expect(short.status()).toBe(200);
  const twoWeeks = (await short.json()) as { id: string; organizerKey: string; slotCount: number };
  expect(twoWeeks.slotCount).toBe(238);

  // Act — Friday 2026-12-11 opens on Fri–Sun, 3 days × 17 hours
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/e/${long.id}?internal=1`);
  await expect(page.locator("[data-slot-week-pager]")).toBeVisible();
  await expect(page.getByRole("heading", { name: "回答のしかた" })).toHaveCount(0);
  const firstCell = await page.locator("button[data-answer-state]").first().boundingBox();
  const submitBar = await page.locator("[data-answer-submit-bar]").boundingBox();
  if (!firstCell || !submitBar) throw new Error("answer cell or submit bar is missing");
  // At least part of the first clock sits above the fixed submit bar.
  expect(firstCell.y + 24).toBeLessThan(submitBar.y);
  await expect(page.getByRole("button", { name: "前の週" })).toBeDisabled();
  await expect(page.locator("button[data-answer-state]")).toHaveCount(51);

  // Act — the next Monday week is seven full days
  await page.getByRole("button", { name: "次の週" }).click();
  await expect(page.locator("button[data-answer-state]")).toHaveCount(119);
  await expect(page.getByRole("columnheader", { name: /12月14日/ })).toBeVisible();
  await expect(page.locator("[data-week-jump]")).toContainText("12/14");
  expect(await weekJumpClips(page)).toBe(false);

  // Act — a tap on this week is still there after leaving and coming back
  await page.locator("button[data-answer-state]").first().click();
  await expect(page.locator("button[data-answer-state='yes']")).toHaveCount(1);
  await page.getByRole("button", { name: "前の週" }).click();
  await expect(page.locator("button[data-answer-state='yes']")).toHaveCount(0);
  await page.getByRole("button", { name: "次の週" }).click();
  await expect(page.locator("button[data-answer-state='yes']")).toHaveCount(1);

  // Act — jump to the week of 2027-03-20 (Saturday; that Monday is 2027-03-15)
  await page.locator("[data-week-jump]").selectOption("2027-03-15");
  await expect(page.locator("[data-week-page]")).toHaveAttribute("data-week-page", "2027-03-15");
  await expect(page.locator("button[data-answer-state]")).toHaveCount(102);
  await expect(page.getByRole("button", { name: "次の週" })).toBeDisabled();

  // Assert — English and Korean use the same control
  await page.goto(`/en/e/${long.id}?internal=1`);
  await expect(page.getByRole("button", { name: "Previous week" })).toBeVisible();
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(page.locator("[data-week-jump]")).toContainText("12/14");
  expect(await weekJumpClips(page)).toBe(false);
  await page.goto(`/ko/e/${long.id}?internal=1`);
  await expect(page.getByRole("button", { name: "이전 주" })).toBeVisible();

  // Assert — two weeks does not gain the pager, and the how-to is one line
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/e/${twoWeeks.id}?internal=1`);
  await expect(page.getByRole("heading", { name: "回答のしかた" })).toHaveCount(0);
  await expect(page.locator("[data-answer-hint='tap']")).toBeVisible();
  await expect(page.locator("[data-answer-hint='click']")).toBeHidden();
  await expect(page.locator("button[data-answer-state]")).toHaveCount(238);
  await expect(page.locator("[data-slot-week-pager]")).toHaveCount(0);
});

test("pages the results heatmap with the recommended week and summarizes untouched times", async ({
  page,
  request,
}) => {
  // Arrange
  const created = await request.post("/api/events?internal=1", post({
    ...LONG,
    title: "[test] 100日 結果の週",
  }, "203.0.113.82"));
  expect(created.status()).toBe(200);
  const event = (await created.json()) as { id: string; organizerKey: string };
  const answered = await request.post(
    `/api/events/${event.id}/availability?internal=1`,
    post(
      {
        displayName: "[test] guest",
        answers: {
          "2026-12-11T10:00": "yes",
          "2026-12-18T15:00": "yes",
        },
        answersVersion: 3,
      },
      "203.0.113.83",
    ),
  );
  expect(answered.status()).toBe(200);
  const answer = (await answered.json()) as { id: string };

  const kept = await request.post(
    "/api/events?internal=1",
    post({ ...TWO_WEEKS, title: "[test] 14日 結果" }, "203.0.113.84"),
  );
  expect(kept.status()).toBe(200);
  const twoWeeks = (await kept.json()) as { id: string; organizerKey: string };
  const shortAnswer = await request.post(
    `/api/events/${twoWeeks.id}/availability?internal=1`,
    post(
      {
        displayName: "[test] guest",
        answers: { "2027-01-01T10:00": "yes" },
        answersVersion: 3,
      },
      "203.0.113.85",
    ),
  );
  expect(shortAnswer.status()).toBe(200);

  // Act — the heatmap opens on the first week, not all 100 days
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/e/${event.id}/results?key=${encodeURIComponent(event.organizerKey)}&internal=1`);
  await expect(page.locator("[data-slot-week-pager]")).toBeVisible();
  await expect(page.locator("[data-slot-column]")).toHaveCount(51);
  await expect(page.locator("[data-heatmap-time]").locator("xpath=ancestor::table").locator("thead th")).toHaveCount(4);

  // Act — the Dec 18 recommendation jumps to that week
  await page.locator('[data-show-week="2026-12-18T15:00"]').click();
  await expect(page.locator("[data-week-page]")).toHaveAttribute("data-week-page", "2026-12-14");
  await expect(page.getByRole("columnheader", { name: "12/18 (金)", exact: true })).toBeVisible();
  await expect(page.locator("[data-week-jump]")).toContainText("12/14");
  expect(await weekJumpClips(page)).toBe(false);

  // Assert — a 14-day heatmap stays one table
  await page.goto(
    `/e/${twoWeeks.id}/results?key=${encodeURIComponent(twoWeeks.organizerKey)}&internal=1`,
  );
  await expect(page.locator("[data-heatmap-time]").first()).toBeVisible();
  const blank = page.locator("[data-heatmap-unanswered]").first();
  await expect(blank).toBeVisible();
  await expect(blank).toContainText("—");
  await expect(blank).toHaveClass(/border-dashed/);
  const full = page.locator("[data-heatmap-attendance]").first();
  await expect(full).toBeVisible();
  await expect(full).toContainText("全員参加可");
  const fontSize = await full.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(12);
  await expect(page.getByRole("link", { name: "設定を直す", exact: true })).toHaveClass(/underline/);
  await expect(page.locator("[data-slot-week-pager]")).toHaveCount(0);
  await expect(page.locator("[data-slot-column]")).toHaveCount(238);
  await expect(page.locator("[data-show-week]")).toHaveCount(0);

  // Act — the saved answer names a count, not every grey clock
  await page.addInitScript(
    ({ eventId, answerId }) => {
      localStorage.setItem(
        `autoki-answer:${eventId}`,
        JSON.stringify({
          id: answerId,
          displayName: "[test] guest",
          answers: { "2026-12-11T10:00": "yes" },
        }),
      );
    },
    { eventId: event.id, answerId: answer.id },
  );
  await page.goto(`/e/${event.id}?internal=1`);
  await expect(page.locator("[data-untouched-summary]")).toContainText("1698");
  await expect(page.locator("[data-untouched-candidates]")).not.toContainText("12月");
});
