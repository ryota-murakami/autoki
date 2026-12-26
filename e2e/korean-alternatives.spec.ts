import { expect, test } from "./fixtures/coverage";

test("opens the Korean When2meet comparison from /ko and keeps the create CTA in Korean", async ({
  page,
}) => {
  // Arrange
  await page.goto("/ko?internal=1");

  // Act — the Korean footer used to open the English comparison index
  await page.getByRole("link", { name: "다른 도구와 비교" }).click();

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/ko/alternatives");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("그룹 일정 도구 비교");
  await expect(page.getByRole("link", { name: "When2meet" }).first()).toBeVisible();

  // Act
  await page.getByRole("link", { name: "When2meet" }).first().click();

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/ko/alternatives/when2meet");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("When2meet(웬투밋)과 Autoki");
  await expect(page.getByRole("link", { name: "비교" })).toBeVisible();
  await page.getByRole("link", { name: "Autoki로 이벤트 만들기" }).first().click();
  await expect(page).toHaveURL((url) => url.pathname === "/ko/create");
});

test("switches When2meet comparison pages across Japanese, English, and Korean", async ({
  page,
}) => {
  // Arrange
  await page.goto("/hikaku/when2meet?internal=1");

  // Act
  await page.locator('nav a[hreflang="ko"]').click();

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/ko/alternatives/when2meet");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");

  // Act
  await page.locator('nav a[hreflang="en"]').click();

  // Assert
  await expect(page).toHaveURL((url) => url.pathname === "/en/alternatives/when2meet");
});
