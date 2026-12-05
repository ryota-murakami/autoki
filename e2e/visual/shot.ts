import { expect, test as base, type Page } from "@playwright/test";
import { FIXED_ISO } from "./clock";

/**
 * Visual tests with the browser clock pinned before the first navigation.
 *
 * Specs import `test` from here. The server clock is frozen separately by
 * `scripts/e2e-freeze-time.mjs`. Functional specs do not use this fixture.
 */
export const test = base.extend({
  page: async ({ page }, run) => {
    await page.clock.setFixedTime(new Date(FIXED_ISO));
    // The create form mounts a second submit bar when the real button leaves
    // the viewport. A full-page shot scrolls, so the bar pops in halfway and
    // the height changes between runs. No other screen observes intersections.
    await page.addInitScript(() => {
      class FrozenIntersectionObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      }
      window.IntersectionObserver = FrozenIntersectionObserver as unknown as typeof IntersectionObserver;
    });
    await run(page);
  },
});

export { expect };

/**
 * Wait for webfonts, then compare a full-page WebP.
 *
 * A page taller than 16000px is shot with a 16000px viewport. Chrome cannot
 * encode a screenshot past 16384px, and the diary index is taller than that.
 *
 * Live clocks and read-only share URLs are masked. The name must be unique
 * inside the file because the snapshot path does not include the test title.
 *
 * @param page - Page already showing the state to keep.
 * @param name - File stem, no extension. Slashes are not allowed.
 */
export async function shoot(page: Page, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  const viewport = page.viewportSize();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  // Chrome's captureScreenshot refuses a bitmap taller than 16384px.
  // The diary index crossed that once the December posts shipped. A tall
  // viewport stays under the limit and still includes the top of the page.
  const tooTall = viewport !== null && height > 16_000;
  if (tooTall) await page.setViewportSize({ width: viewport.width, height: 16_000 });
  await expect(page).toHaveScreenshot(`${name}.webp`, {
    fullPage: !tooTall,
    mask: [page.getByTestId("live-clocks"), page.locator("input[readonly]")],
    maskColor: "#808080",
  });
}

/**
 * Turn a pathname into a screenshot stem.
 *
 * `/` becomes `home`. Slashes become hyphens, so
 * `/en/blog/2026-10-22-hello` is `en-blog-2026-10-22-hello`. Hyphens that
 * are already in a slug stay. The stem matches the committed WebP files.
 *
 * @param pathname - Path with no query.
 * @returns A stem with no slashes.
 */
export function shotName(pathname: string): string {
  if (pathname === "/") return "home";
  return pathname.replace(/^\//, "").replaceAll("/", "-");
}
