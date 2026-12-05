import { VISUAL_PAGE_PATHS } from "../screens";
import { expect, shoot, shotName, test } from "./shot";

for (const pathname of VISUAL_PAGE_PATHS) {
  test(`shows ${pathname}`, async ({ page, baseURL }) => {
    // Arrange — ja-JP would turn /en pages into Japanese. The saved choice keeps them English.
    if (pathname === "/en" || pathname.startsWith("/en/")) {
      await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL }]);
    }
    const response = await page.goto(`${pathname}?internal=1`);

    // Assert
    expect(response, pathname).not.toBeNull();
    expect(response!.status(), pathname).toBeLessThan(400);
    await shoot(page, shotName(pathname));
  });
}
