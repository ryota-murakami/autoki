import { expect, test } from "./fixtures/coverage";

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

test("opens the newest diary post from the Japanese home card", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal("/"));
  const card = page.locator("[data-home-blog-teaser] a");

  // Assert — the card is the latest Japanese post, and the create button stays.
  await expect(page.getByRole("link", { name: "無料で始める" })).toBeVisible();
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("href", /\/blog\/\d{4}-\d{2}-\d{2}-/);
  const href = await card.getAttribute("href");
  const title = (await card.locator("h2").innerText()).trim();
  await card.click();
  await expect(page).toHaveURL(new RegExp(`${href!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  await expect(page.locator("h1")).toHaveText(title);
});

test("opens the newest diary post from the English home card", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal("/en"));
  const card = page.locator("[data-home-blog-teaser] a");

  // Assert
  await expect(page.getByRole("link", { name: "Start for free" })).toBeVisible();
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("href", /\/en\/blog\/\d{4}-\d{2}-\d{2}-/);
  await expect(card.getByText("Read the latest post")).toBeVisible();
  const href = await card.getAttribute("href");
  const title = (await card.locator("h2").innerText()).trim();
  await card.click();
  await expect(page).toHaveURL(new RegExp(`${href!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  await expect(page.locator("h1")).toHaveText(title);
});

test("hides the diary card on the Korean home", async ({ page }) => {
  // Arrange / Act
  await page.goto(internal("/ko"));

  // Assert
  await expect(page.getByRole("link", { name: "무료로 시작" })).toBeVisible();
  await expect(page.locator("[data-home-blog-teaser]")).toHaveCount(0);
});
