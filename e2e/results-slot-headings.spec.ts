import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures/coverage";
import {
  BASELINE_EVENT_ID,
  BASELINE_ORGANIZER_KEY,
  FIXED_EVENT_ID,
  FIXED_ORGANIZER_KEY,
} from "./fixtures/baseline";

/**
 * Open an organizer URL with the internal flag.
 *
 * @param path - Path plus query, without `internal`.
 * @returns The URL Playwright should open.
 */
function internal(path: string): string {
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}internal=1`;
}

type HeadingMeasure = {
  date: string;
  clock: string;
  sameLine: boolean;
  clockRects: number;
  dateRects: number;
  cellOverflows: boolean;
};

/**
 * Read each person-table column heading after layout.
 *
 * @param page - Results page with `[data-person-table]` on screen.
 * @returns One row per candidate column.
 */
async function readHeadings(page: Page): Promise<HeadingMeasure[]> {
  return page.locator("[data-slot-column]").evaluateAll((cells: Element[]) =>
    cells.map((th) => {
      const date = th.querySelector("[data-slot-date]");
      const clock = th.querySelector("[data-slot-clock]");
      const dateBox = date?.getBoundingClientRect();
      const clockBox = clock?.getBoundingClientRect();
      return {
        date: date?.textContent ?? "",
        clock: clock?.textContent ?? "",
        sameLine: Boolean(dateBox && clockBox && Math.abs(dateBox.top - clockBox.top) < 1),
        clockRects: clock ? clock.getClientRects().length : 0,
        dateRects: date ? date.getClientRects().length : 0,
        cellOverflows: th.scrollWidth > th.clientWidth + 1,
      };
    }),
  );
}

/**
 * Whether the person table's scroller hides columns.
 *
 * @param page - Results page.
 * @returns True when a sideways swipe reveals more columns.
 */
async function personTableScrolls(page: Page): Promise<boolean> {
  return page.locator("[data-person-table]").evaluate((table: Element) => {
    const scroller = table.parentElement;
    if (!scroller) return false;
    return scroller.scrollWidth > scroller.clientWidth + 1;
  });
}

const FEW_JA = { date: "12/1 (火)", clock: "09:00–10:00" };
const FEW_EN = { date: "12/1 (Tue)", clock: "09:00–10:00" };
const FEW_KO = { date: "12/1 (화)", clock: "09:00–10:00" };
const FEW_JA_NY = { date: "11/30 (月)", clock: "19:00–20:00" };
const FEW_EN_NY = { date: "11/30 (Mon)", clock: "19:00–20:00" };
const FEW_KO_NY = { date: "11/30 (월)", clock: "19:00–20:00" };

const MANY_DAYS = ["2027-06-08", "2027-06-09", "2027-06-10", "2027-06-11"] as const;
const MANY_TIMES = ["10:00", "11:00", "14:00"] as const;
const MANY_KEYS = MANY_DAYS.flatMap((day) => MANY_TIMES.map((time) => `${day}T${time}`));

const MANY_JA = [
  { date: "6/8 (火)", clock: "10:00–11:00" },
  { date: "6/8 (火)", clock: "11:00–12:00" },
  { date: "6/8 (火)", clock: "14:00–15:00" },
  { date: "6/9 (水)", clock: "10:00–11:00" },
  { date: "6/9 (水)", clock: "11:00–12:00" },
  { date: "6/9 (水)", clock: "14:00–15:00" },
  { date: "6/10 (木)", clock: "10:00–11:00" },
  { date: "6/10 (木)", clock: "11:00–12:00" },
  { date: "6/10 (木)", clock: "14:00–15:00" },
  { date: "6/11 (金)", clock: "10:00–11:00" },
  { date: "6/11 (金)", clock: "11:00–12:00" },
  { date: "6/11 (金)", clock: "14:00–15:00" },
];

const MANY_EN = [
  { date: "6/8 (Tue)", clock: "10:00–11:00" },
  { date: "6/8 (Tue)", clock: "11:00–12:00" },
  { date: "6/8 (Tue)", clock: "14:00–15:00" },
  { date: "6/9 (Wed)", clock: "10:00–11:00" },
  { date: "6/9 (Wed)", clock: "11:00–12:00" },
  { date: "6/9 (Wed)", clock: "14:00–15:00" },
  { date: "6/10 (Thu)", clock: "10:00–11:00" },
  { date: "6/10 (Thu)", clock: "11:00–12:00" },
  { date: "6/10 (Thu)", clock: "14:00–15:00" },
  { date: "6/11 (Fri)", clock: "10:00–11:00" },
  { date: "6/11 (Fri)", clock: "11:00–12:00" },
  { date: "6/11 (Fri)", clock: "14:00–15:00" },
];

const MANY_KO = [
  { date: "6/8 (화)", clock: "10:00–11:00" },
  { date: "6/8 (화)", clock: "11:00–12:00" },
  { date: "6/8 (화)", clock: "14:00–15:00" },
  { date: "6/9 (수)", clock: "10:00–11:00" },
  { date: "6/9 (수)", clock: "11:00–12:00" },
  { date: "6/9 (수)", clock: "14:00–15:00" },
  { date: "6/10 (목)", clock: "10:00–11:00" },
  { date: "6/10 (목)", clock: "11:00–12:00" },
  { date: "6/10 (목)", clock: "14:00–15:00" },
  { date: "6/11 (금)", clock: "10:00–11:00" },
  { date: "6/11 (금)", clock: "11:00–12:00" },
  { date: "6/11 (금)", clock: "14:00–15:00" },
];

/**
 * Assert every heading matches the locale's date and an unsplit clock.
 *
 * @param page - Results page already at the viewport under test.
 * @param expected - One entry per column, in table order.
 * @param sameLine - True at 1440, false at 390.
 */
async function expectHeadings(
  page: Page,
  expected: Array<{ date: string; clock: string }>,
  sameLine: boolean,
): Promise<void> {
  await expect(page.locator("[data-person-table]")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const headings = await readHeadings(page);
  expect(headings).toEqual(
    expected.map((slot) => ({
      date: slot.date,
      clock: slot.clock,
      sameLine,
      clockRects: 1,
      dateRects: 1,
      cellOverflows: false,
    })),
  );
  const clocks = await page.locator("[data-heatmap-clock]").evaluateAll((nodes: Element[]) =>
    nodes.map((node) => ({
      text: node.textContent ?? "",
      rects: node.getClientRects().length,
    })),
  );
  expect(clocks.length).toBeGreaterThan(0);
  for (const clock of clocks) {
    expect(clock.text).toMatch(/^\d{2}:\d{2}–\d{2}:\d{2}$/);
    expect(clock.rects).toBe(1);
  }
}

test("keeps one Japanese candidate on one line at 1440 and two lines at 390", async ({ page }) => {
  // Arrange
  const path = internal(`/e/${BASELINE_EVENT_ID}/results?key=${BASELINE_ORGANIZER_KEY}`);

  // Act
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(path);

  // Assert — desktop is `12/1 (火) 09:00–10:00` with no scroll
  await expectHeadings(page, [FEW_JA], true);
  expect(await personTableScrolls(page)).toBe(false);
  await expect(page.locator("[data-scroll-hint]")).toHaveCount(0);

  // Act
  await page.setViewportSize({ width: 390, height: 844 });

  // Assert — phone stacks the date over `09:00–10:00`
  await expectHeadings(page, [FEW_JA], false);
  expect(await personTableScrolls(page)).toBe(false);

  // Act — New York is the previous evening, still one range
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator("#results-timezone").selectOption("America/New_York");

  // Assert
  await expectHeadings(page, [FEW_JA_NY], true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectHeadings(page, [FEW_JA_NY], false);
});

test("keeps English and Korean candidate headers from splitting the clock", async ({ page }) => {
  // Arrange
  const key = BASELINE_ORGANIZER_KEY;
  const id = BASELINE_EVENT_ID;

  // Act / Assert — English desktop, phone, then New York
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(internal(`/en/e/${id}/results?key=${key}`));
  await expectHeadings(page, [FEW_EN], true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectHeadings(page, [FEW_EN], false);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator("#results-timezone").selectOption("America/New_York");
  await expectHeadings(page, [FEW_EN_NY], true);

  // Act / Assert — Korean
  await page.goto(internal(`/ko/e/${id}/results?key=${key}`));
  await expectHeadings(page, [FEW_KO], true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectHeadings(page, [FEW_KO], false);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator("#results-timezone").selectOption("America/New_York");
  await expectHeadings(page, [FEW_KO_NY], true);
});

test("fits four candidate columns at 1440 without a sideways scroll", async ({ page, request }) => {
  // Arrange — four clocks used to force a 14rem floor and a false overflow
  const keys = ["2026-12-28T10:00", "2026-12-28T11:00", "2026-12-28T14:00", "2026-12-28T15:00"];
  const created = await request.post("/api/events?internal=1", {
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.93",
    },
    data: {
      title: "[test] 見出し4列",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "datetimes",
      specificDatetimes: keys,
      slotDurationMinutes: 60,
    },
  });
  expect(created.status()).toBe(200);
  const event = (await created.json()) as { id: string; organizerKey: string };
  const answered = await request.post(`/api/events/${event.id}/availability?internal=1`, {
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.94",
    },
    data: {
      displayName: "四列太郎",
      answers: { [keys[0]!]: "yes" },
    },
  });
  expect(answered.status()).toBe(200);

  // Act
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(internal(`/e/${event.id}/results?key=${event.organizerKey}`));

  // Assert — the clocks stay one line, and the card does not ask to scroll
  await expectHeadings(
    page,
    [
      { date: "12/28 (月)", clock: "10:00–11:00" },
      { date: "12/28 (月)", clock: "11:00–12:00" },
      { date: "12/28 (月)", clock: "14:00–15:00" },
      { date: "12/28 (月)", clock: "15:00–16:00" },
    ],
    true,
  );
  expect(await personTableScrolls(page)).toBe(false);
  await expect(page.locator("[data-scroll-hint]")).toHaveCount(0);
});

test("scrolls twelve candidate columns without breaking the clock range", async ({ page, request }) => {
  // Arrange — four days × three clocks is more than the card can show at 1440
  const created = await request.post("/api/events?internal=1", {
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.91",
    },
    data: {
      title: "[test] 見出し12列",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "datetimes",
      specificDatetimes: MANY_KEYS,
      slotDurationMinutes: 60,
    },
  });
  expect(created.status()).toBe(200);
  const event = (await created.json()) as { id: string; organizerKey: string };
  const answered = await request.post(`/api/events/${event.id}/availability?internal=1`, {
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.92",
    },
    data: {
      displayName: "見出し太郎",
      answers: { [MANY_KEYS[0]!]: "yes" },
    },
  });
  expect(answered.status()).toBe(200);

  const cases = [
    { path: `/e/${event.id}/results?key=${event.organizerKey}`, headings: MANY_JA, hint: "横にスクロール" },
    { path: `/en/e/${event.id}/results?key=${event.organizerKey}`, headings: MANY_EN, hint: "Scroll sideways" },
    { path: `/ko/e/${event.id}/results?key=${event.organizerKey}`, headings: MANY_KO, hint: "가로로 스크롤" },
  ];

  for (const item of cases) {
    // Act
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(internal(item.path));

    // Assert — one line per column, and the row scrolls instead of squeezing
    await expectHeadings(page, item.headings, true);
    expect(await personTableScrolls(page)).toBe(true);
    const card = page.locator("div.rounded-2xl").filter({ has: page.locator("[data-person-table]") });
    await expect(card.locator("[data-scroll-hint]")).toHaveText(item.hint);

    // Act
    await page.setViewportSize({ width: 390, height: 844 });

    // Assert — date over the full range, still scrolling
    await expectHeadings(page, item.headings, false);
    expect(await personTableScrolls(page)).toBe(true);
  }
});

test("keeps attendance clocks on one line in ja, en, and ko", async ({ page }) => {
  // Arrange
  const cases = [
    {
      path: `/e/${FIXED_EVENT_ID}/results?key=${FIXED_ORGANIZER_KEY}`,
      date: "12月5日 (土)",
      yours: "あなたの時間: 19:00–21:00",
    },
    {
      path: `/en/e/${FIXED_EVENT_ID}/results?key=${FIXED_ORGANIZER_KEY}`,
      date: "Dec 5 (Sat)",
      yours: "Your time: 19:00–21:00",
    },
    {
      path: `/ko/e/${FIXED_EVENT_ID}/results?key=${FIXED_ORGANIZER_KEY}`,
      date: "12월 5일 (토)",
      yours: "내 시간: 19:00–21:00",
    },
  ];

  for (const item of cases) {
    // Act
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(internal(item.path));

    // Assert — the decided range is one line on the card
    const heading = page.getByRole("heading", { level: 3, name: `${item.date} 09:00–11:00` });
    await expect(heading).toBeVisible();
    const clock = heading.getByText("09:00–11:00", { exact: true });
    await expect(clock).toBeVisible();
    expect(await clock.evaluate((node: Element) => node.getClientRects().length)).toBe(1);
    expect(await clock.innerText()).toBe("09:00–11:00");

    // Act
    await page.locator("#results-timezone").selectOption("America/New_York");

    // Assert — the viewer range is not split at the dash
    const yours = page.getByText(item.yours, { exact: true });
    await expect(yours).toBeVisible();
    const text = await yours.innerText();
    expect(text).toBe(item.yours);
    expect(text).not.toMatch(/19:00\n/);
    expect(text).not.toMatch(/–\n/);

    // Act
    await page.setViewportSize({ width: 390, height: 844 });

    // Assert
    expect(await clock.evaluate((node) => node.getClientRects().length)).toBe(1);
    const phoneText = await yours.innerText();
    expect(phoneText).toContain("19:00–21:00");
    expect(phoneText).not.toMatch(/19:00\n/);
    expect(phoneText).not.toMatch(/–\n/);
  }
});
