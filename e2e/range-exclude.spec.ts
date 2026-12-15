import { expect, test } from "./fixtures/coverage";
import { submitCreateForm } from "./schedule-flow";

const RANGE = {
  title: "[test] 期間から1日外す",
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range" as const,
  rangeStart: "2099-01-15",
  rangeEnd: "2099-01-19",
  timeStartMinutes: 10 * 60,
  timeEndMinutes: 11 * 60,
  slotDurationMinutes: 60,
  excludedDays: ["2099-01-17"],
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

test("leaves a day out of a range on the answer page and can put it back", async ({
  page,
  request,
}) => {
  // Arrange — a fixed January 2099 range, with the 17th left out
  const created = await request.post("/api/events?internal=1", post(RANGE, "203.0.113.120"));
  expect(created.status()).toBe(200);
  const event = (await created.json()) as { id: string; organizerKey: string };

  // Assert — the answer grid has the 15th and the 19th, and not the 17th
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/e/${event.id}?internal=1`);
  await expect(page.getByRole("columnheader", { name: /1月15日/ })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /1月19日/ })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /1月17日/ })).toHaveCount(0);

  const results = await request.get(
    `/api/events/${event.id}/results?key=${encodeURIComponent(event.organizerKey)}&internal=1`,
  );
  expect(results.status()).toBe(200);
  const resultBody = (await results.json()) as { event: { slotKeys: string[] } };
  expect(resultBody.event.slotKeys.some((key) => key.startsWith("2099-01-17"))).toBe(false);
  expect(resultBody.event.slotKeys.some((key) => key.startsWith("2099-01-15"))).toBe(true);

  // Act — the create form starts with every day, then one tap leaves a day out
  await page.goto("/create?internal=1");
  const count = page.locator("[data-range-day-count]");
  await expect(count).toBeVisible();
  const before = await count.textContent();
  const day = page.locator("[data-range-day]").nth(1);
  const excluded = await day.getAttribute("data-range-day");
  await day.click();
  await expect(day).toHaveAttribute("data-range-excluded", "true");
  await expect(day).toHaveClass(/line-through/);
  await expect(count).not.toHaveText(before ?? "");
  await page.locator("#title").fill("[test] 画面から1日外す");
  await submitCreateForm(page, "イベントを作成");
  await expect(page).toHaveURL((url) => /\/e\/[^/]+\/created$/.test(url.pathname));
  const id = new URL(page.url()).pathname.split("/")[2] ?? "";
  const loaded = await request.get(`/api/events/${id}?internal=1`);
  const body = (await loaded.json()) as { excludedDays?: string[]; slotKeys: string[] };
  expect(body.excludedDays).toEqual([excluded]);
  expect(body.slotKeys.some((key) => key.startsWith(excluded ?? "missing"))).toBe(false);

  // Act — edit puts that day back
  await page.goto(`/e/${event.id}/edit?key=${encodeURIComponent(event.organizerKey)}&internal=1`);
  const leftOut = page.locator('[data-range-day="2099-01-17"]');
  await expect(leftOut).toHaveAttribute("data-range-excluded", "true");
  await leftOut.click();
  await expect(leftOut).toHaveAttribute("data-range-excluded", "false");
  await submitCreateForm(page, "この内容で保存");
  await expect(page.getByText("保存しました。共有リンクはそのままです。")).toBeVisible();
  const restored = await request.get(`/api/events/${event.id}?internal=1`);
  const restoredBody = (await restored.json()) as { excludedDays?: string[]; slotKeys: string[] };
  expect(restoredBody.excludedDays).toBeUndefined();
  expect(restoredBody.slotKeys.some((key) => key.startsWith("2099-01-17"))).toBe(true);

  // Assert — English, Korean, and a template that starts on specific days can reach the same control
  await page.goto("/en/create?internal=1");
  await expect(page.locator("[data-range-day-count]")).toContainText("of");
  await page.goto("/ko/create?internal=1");
  await expect(page.locator("[data-range-day-count]")).toContainText("일 중");
  await page.goto("/create?template=bonenkai&internal=1");
  await expect(page.locator("[data-range-day]")).toHaveCount(0);
  await page.getByRole("button", { name: "期間で指定" }).click();
  await expect(page.locator("[data-range-day]").first()).toBeVisible();
});
