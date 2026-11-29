import { publicPaths } from "../public-paths";
import { expect, shoot, shotName, test } from "./shot";

const paths = publicPaths();

for (const pathname of paths) {
  test(`shows ${pathname}`, async ({ page }) => {
    // Arrange / Act
    const response = await page.goto(`${pathname}?internal=1`);

    // Assert
    expect(response, pathname).not.toBeNull();
    expect(response!.status(), pathname).toBeLessThan(400);
    await shoot(page, shotName(pathname));
  });
}
