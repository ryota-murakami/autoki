import { VISUAL_PAGE_PATHS } from "../screens";
import { expect, shoot, shotName, test } from "./shot";

for (const pathname of VISUAL_PAGE_PATHS) {
  test(`shows ${pathname}`, async ({ page }) => {
    // Arrange / Act
    const response = await page.goto(`${pathname}?internal=1`);

    // Assert
    expect(response, pathname).not.toBeNull();
    expect(response!.status(), pathname).toBeLessThan(400);
    await shoot(page, shotName(pathname));
  });
}
