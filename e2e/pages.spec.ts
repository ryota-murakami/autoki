import { expect, test } from "./fixtures/coverage";
import { GUIDE_SCREEN_PATHS } from "./screens";

test("opens one page of each guide template", async ({ page }) => {
  // City pairs, use cases, and comparisons are one screen with different words.
  for (const pathname of GUIDE_SCREEN_PATHS) {
    // Act
    const response = await page.goto(`${pathname}?internal=1`);

    // Assert
    expect(response, pathname).not.toBeNull();
    expect(response!.status(), pathname).toBeLessThan(400);
    await expect(page.locator("h1").first()).toBeVisible();
  }
});

test("renders the diary feeds, sitemap, robots, and llms.txt", async ({ request }) => {
  // Arrange
  const paths = [
    "/sitemap.xml",
    "/robots.txt",
    "/manifest.webmanifest",
    "/llms.txt",
    "/blog/feed.xml",
    "/en/blog/feed.xml",
  ];

  // Act / Assert
  for (const pathname of paths) {
    const response = await request.get(`${pathname}?internal=1`);
    expect(response.status(), pathname).toBeLessThan(400);
  }
});

test("renders open graph images for the seeded event in every locale", async ({ page, request }) => {
  // Arrange — Next appends a build hash to the image route, so the page meta is the stable URL
  const paths = ["/e/e2eFixEvt01", "/en/e/e2eFixEvt01", "/ko/e/e2eFixEvt01"];

  // Act / Assert
  for (const pathname of paths) {
    await page.goto(`${pathname}?internal=1`);
    const content = await page.locator('meta[property="og:image"]').first().getAttribute("content");
    expect(content, pathname).toBeTruthy();
    const image = new URL(content!, "http://127.0.0.1");
    const response = await request.get(`${image.pathname}${image.search}`);
    expect(response.status(), image.pathname).toBe(200);
    expect(response.headers()["content-type"] ?? "", image.pathname).toContain("image/");
  }
});
