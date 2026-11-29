import { expect, test } from "./fixtures/coverage";
import { publicPaths } from "./public-paths";

const paths = publicPaths();

for (const pathname of paths) {
  test(`renders ${pathname}`, async ({ page }) => {
    // Arrange
    const target = `${pathname}?internal=1`;

    // Act
    const response = await page.goto(target);

    // Assert — a sitemap URL is a real page, not a 404
    expect(response, pathname).not.toBeNull();
    expect(response!.status(), pathname).toBeLessThan(400);
    await expect(page.locator("body")).toBeVisible();
  });
}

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
