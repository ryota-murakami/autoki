import { expect, test } from "./fixtures/coverage";
import {
  CONFIRMED_EVENT_ID,
  CONFIRMED_ORGANIZER_KEY,
  SLOT_EVENT_ID,
  SLOT_ORGANIZER_KEY,
} from "./fixtures/baseline";
import { submitCreateForm } from "./schedule-flow";

/**
 * Open a page with the internal flag.
 *
 * @param path - Path plus query, without `internal`.
 * @returns The URL Playwright should open.
 */
function internal(path: string): string {
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}internal=1`;
}

test("keeps each edit candidate date on the same row as 外す at 390", async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(internal(`/e/${SLOT_EVENT_ID}/edit?key=${SLOT_ORGANIZER_KEY}`));
  const rows = page.locator("[data-candidate-slot]");
  await expect(rows.first()).toBeVisible();

  // Act
  const first = rows.first();
  const date = first.locator("span").first();
  const remove = first.getByRole("button", { name: "外す", exact: true });
  const dateBox = await date.boundingBox();
  const removeBox = await remove.boundingBox();
  const list = page.locator("ul").filter({ has: rows.first() });

  // Assert — the date is fully on screen, and 外す sits beside it
  await expect(date).toBeVisible();
  await expect(remove).toBeVisible();
  if (!dateBox || !removeBox) throw new Error("candidate date or 外す has no box");
  expect(Math.abs(dateBox.y - removeBox.y)).toBeLessThan(12);
  expect(removeBox.x).toBeGreaterThan(dateBox.x);
  expect(await list.evaluate((node: Element) => getComputedStyle(node).overflowY)).not.toBe("auto");
  expect(await list.evaluate((node: Element) => (node as HTMLElement).scrollHeight - (node as HTMLElement).clientHeight)).toBeLessThan(2);
});

test("keeps a confirmed candidate date horizontal at 390 and 1280", async ({ page }) => {
  // Arrange — the locked note used to squeeze the date into a 2px column
  const path = internal(`/e/${CONFIRMED_EVENT_ID}/edit?key=${CONFIRMED_ORGANIZER_KEY}`);

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(path);
    const row = page.locator("[data-candidate-locked]");
    await expect(row).toBeVisible();
    const date = row.locator("span").first();
    const note = row.getByText("確定した時間は外せません。先に確定を解除してください。", { exact: true });

    // Act
    const rowBox = await row.boundingBox();
    const dateBox = await date.boundingBox();
    const noteBox = await note.boundingBox();

    // Assert — the date stays a short horizontal line, and the note stays readable
    await expect(date).toBeVisible();
    await expect(note).toBeVisible();
    if (!rowBox || !dateBox || !noteBox) throw new Error("confirmed candidate row has no box");
    expect(dateBox.width).toBeGreaterThan(160);
    expect(dateBox.height).toBeLessThan(48);
    expect(rowBox.height).toBeLessThan(120);
    expect(noteBox.width).toBeGreaterThan(160);
    expect(noteBox.height).toBeLessThan(64);
    if (width === 390) {
      expect(noteBox.y).toBeGreaterThan(dateBox.y + dateBox.height - 2);
    }
  }
});

test("shows the whole organizer results URL after create", async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(internal("/create"));
  await page.locator("#title").fill(`[test] URL折り返し ${Date.now()}`);
  await submitCreateForm(page, "イベントを作成");
  await expect(page.getByRole("heading", { name: "イベントを作成しました", exact: true })).toBeVisible();

  // Act
  const results = page.locator("[data-results-url]");
  const text = ((await results.textContent()) ?? "").replace(/\s+/g, "");

  // Assert — the secret stays on screen instead of an ellipsis
  expect(text).toMatch(/\/results\?key=/);
  expect(text.includes("…")).toBe(false);
  const overflow = await results.evaluate((node: Element) => {
    const style = getComputedStyle(node);
    return {
      overflow: style.overflow,
      textOverflow: style.textOverflow,
      scrollWidth: (node as HTMLElement).scrollWidth,
      clientWidth: (node as HTMLElement).clientWidth,
    };
  });
  expect(overflow.textOverflow).not.toBe("ellipsis");
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
});

test("uses attendance copy and equal date and time fields", async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(internal("/create"));
  await page.getByRole("button", { name: "日時を決めて出欠を聞く" }).click();

  // Assert
  await expect(page.getByText("選ぶと、出欠の日付と時間が入ります。", { exact: true })).toBeVisible();
  await expect(page.getByText("送信すると、この日時で出欠を聞きます", { exact: true })).toBeVisible();
  await expect(page.getByText("送信すると、この候補が作られます", { exact: true })).toHaveCount(0);
  const fields = page.locator("[data-fixed-fields]").first();
  const date = fields.locator("#fixed-date-0");
  const start = fields.locator("#fixed-start-0");
  const end = fields.locator("#fixed-end-0");
  const dateBox = await date.boundingBox();
  const startBox = await start.boundingBox();
  const endBox = await end.boundingBox();
  if (!dateBox || !startBox || !endBox) throw new Error("attendance fields have no box");
  expect(Math.abs(dateBox.width - startBox.width)).toBeLessThan(2);
  expect(Math.abs(startBox.width - endBox.width)).toBeLessThan(2);
});

test("shows Time difference and the language switch on the English phone header", async ({ page }) => {
  // Arrange / Act
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(internal("/en"));

  // Assert
  await expect(page.getByRole("link", { name: "Time difference", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "JA", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "EN", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "KO", exact: true })).toBeVisible();
  const header = page.locator("header");
  expect(await header.evaluate((node: Element) => (node as HTMLElement).scrollWidth)).toBeLessThanOrEqual(390);
});

test("keeps the Friendsgiving page and does not lead with it after Thanksgiving", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal("/en/use-cases"));
  const labels = await page.locator("main ul li a span.font-semibold").allTextContents();
  const month = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", month: "numeric" }).format(new Date()),
  );

  // Assert — the page stays
  expect(labels.includes("Friendsgiving")).toBe(true);
  await expect(page.getByRole("link", { name: /Friendsgiving/ })).toBeVisible();
  // December and January are past Thanksgiving, so Friendsgiving is last
  if (month === 12 || month === 1) {
    expect(labels[0] === "Friendsgiving").toBe(false);
    expect(labels.at(-1)).toBe("Friendsgiving");
  }

  // Act — the English home chips and footer follow the same season
  await page.goto(internal("/en"));
  const chips = await page.locator("[data-cta-placement='template_chip_home']").allTextContents();
  const footer = await page
    .locator("footer")
    .getByRole("navigation", { name: "Start from the kind of plan" })
    .locator("ul a")
    .allTextContents();

  // Assert
  if (month === 12 || month === 1) {
    expect(chips.includes("Friendsgiving")).toBe(false);
    expect(footer.includes("Friendsgiving")).toBe(false);
    expect(footer.includes("Holiday party")).toBe(false);
  }
});

test("leads the late-December home and demo with the New Year party", async ({ page }) => {
  // Arrange — the functional suite uses the wall clock. This check is the 12/27 season.
  const month = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", month: "numeric" }).format(new Date()),
  );
  const day = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", day: "numeric" }).format(new Date()),
  );
  test.skip(!(month === 1 || (month === 12 && day >= 21)), "year-end season is still open");

  // Act / Assert — banner, first chip, and demo title follow January
  await page.goto(internal("/"));
  await expect(page.locator("[data-seasonal-title]")).toContainText("1月の金曜夜");
  await expect(page.locator("[data-cta-placement='template_chip_home']").first()).toHaveText("新年会");
  await expect(page.locator("body")).not.toContainText("忘年会");

  await page.goto(internal("/en"));
  await expect(page.locator("[data-seasonal-title]")).toContainText("January Friday evenings");
  await expect(page.locator("[data-cta-placement='template_chip_home']").first()).toHaveText("New Year party");
  await expect(page.locator("body")).not.toContainText("Holiday party");
  await expect(page.getByText("Each person sees the times in their own local time, and can switch the zone.")).toBeVisible();

  await page.goto(internal("/ko"));
  await expect(page.locator("[data-seasonal-title]")).toContainText("1월 금요일 저녁");
  await expect(page.locator("[data-cta-placement='template_chip_home']").first()).toHaveText("신년회");
  await expect(page.locator("body")).not.toContainText("송년회");

  await page.goto(internal("/demo"));
  await expect(page.getByText("新年会", { exact: true })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("忘年会");
  await page.goto(internal("/en/demo"));
  await expect(page.getByText("New Year party", { exact: true })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Holiday party");
  await page.goto(internal("/ko/demo"));
  await expect(page.getByText("신년회", { exact: true })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("송년회");
});

test("matches the home preview dates to the demo evenings", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal("/demo"));
  const demo = await page.locator("body").innerText();
  await page.goto(internal("/"));
  const preview = page.locator("[data-home-preview]");

  // Assert — the figure used to keep 9/10–9/12
  await expect(preview).toBeVisible();
  const when = ((await preview.innerText()) ?? "").replace(/\s+/g, " ");
  const day = when.match(/(\d{1,2}\/\d{1,2})/);
  expect(day?.[1]).toBeTruthy();
  const [month, date] = day![1]!.split("/");
  expect(
    demo.includes(day![1]!) || demo.includes(`${Number(month)}月${Number(date)}日`),
  ).toBe(true);
});

test("keeps the edit back link above the phone save bar", async ({ page }) => {
  // Arrange — the back link sits after the form, and the save bar used to cover it
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(internal(`/e/${SLOT_EVENT_ID}/edit?key=${SLOT_ORGANIZER_KEY}`));
  const back = page.getByRole("link", { name: "結果ページへ戻る", exact: true });
  const bar = page.locator("[data-edit-save-bar]");
  await expect(back).toBeVisible();
  await expect(bar).toBeVisible();

  // Act — scroll to the end, where the last control has to clear the bar
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const backBox = await back.boundingBox();
  const barBox = await bar.boundingBox();

  // Assert
  if (!backBox || !barBox) throw new Error("edit back link or save bar has no box");
  expect(backBox.y + backBox.height).toBeLessThanOrEqual(barBox.y);
});

test("starts the edit add-candidate fields on the day after the last candidate", async ({
  page,
}) => {
  // Arrange — the slot fixture is 2027-03-17, 09:00–11:00. Tomorrow at 10:00 would ignore it.
  await page.goto(internal(`/e/${SLOT_EVENT_ID}/edit?key=${SLOT_ORGANIZER_KEY}`));

  // Assert — the add fields follow the event, not the blank-form default
  await expect(page.locator("#candidate-date")).toBeVisible();
  await expect(page.locator("#candidate-date")).toHaveText("3月18日 (木)");
  await expect(page.locator("#candidate-time")).toHaveValue(String(9 * 60));
});
