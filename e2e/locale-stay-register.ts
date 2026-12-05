import { expect, test } from "./fixtures/coverage";
import {
  SITEMAP_KINDS,
  openPath,
  pages,
  settled,
  visitors,
  type Visitor,
} from "./locale-matrix";
import { expectLocaleSteady, installStayClock, workerOrigin } from "./locale-stay";

/** Playwright shards are a contiguous slice, so the slow tests are split across four files. */
export const STAY_PARTS = 4;

/**
 * Visitors for one shard file.
 *
 * `index % 4` spreads browsers across `locale-mix-N-stay.spec.ts`. Those
 * files sit between the fast snapshot files, so each shard runs some of
 * the 3s checks.
 *
 * @param part - 0, 1, 2, or 3. Matches the file's mix number minus one.
 * @returns The visitors that file owns.
 */
export function stayPart(part: number): Visitor[] {
  return visitors.filter((_, index) => index % STAY_PARTS === part);
}

/**
 * Register the 3s stay tests for one slice of visitors.
 *
 * Called from the top level of a spec file while Playwright is collecting
 * tests. Each cell is its own test so a shard can split them.
 *
 * @param selected - Visitors from {@link stayPart}.
 */
export function registerStayTests(selected: readonly Visitor[]): void {
  for (const visitor of selected) {
    test.describe(visitor.label, () => {
        test.use({ locale: visitor.locale });

      for (const target of pages) {
        const stay = settled(target.pathname, visitor);

        test(`opening ${target.pathname} does not leave ${stay.pathname}`, async ({ page, baseURL }) => {
          // Arrange — clock before goto, cookie on this worker's origin
          await installStayClock(page);
          if (visitor.cookie) {
            await page.context().addCookies([
              { name: "NEXT_LOCALE", value: visitor.cookie, url: workerOrigin(baseURL) },
            ]);
          }
          const origin = workerOrigin(baseURL);
          // Playwright's `locale` replaces Accept-Language. A mismatch has to put the header back.
          const localePrimary = visitor.locale.split("-")[0]?.toLowerCase();
          const headerPrimary = visitor.acceptLanguage.split(/[-,;]/)[0]?.toLowerCase();
          if (localePrimary !== headerPrimary) {
            await page.route("**/*", async (route) => {
              if (new URL(route.request().url()).origin !== origin) {
                await route.continue();
                return;
              }
              await route.continue({
                headers: {
                  ...route.request().headers(),
                  "accept-language": visitor.acceptLanguage,
                },
              });
            });
          }

          // Act
          const response = await page.goto(openPath(target));

          // Assert — final document is the page language, then 3s of page time changes nothing
          expect(response?.status() ?? 0).toBeLessThan(400);
          await expectLocaleSteady(page, stay.pathname, stay.lang, origin);
        });
      }
    });
  }
}

/** Fails when a sitemap route kind has no stay page. */
export function registerKindTest(): void {
  test("covers every sitemap route kind", () => {
    // Arrange
    const kinds = new Set(pages.map((page) => page.kind));

    // Assert — a new sitemap kind without a row fails here
    for (const kind of SITEMAP_KINDS) {
      expect(kinds.has(kind), kind).toBe(true);
    }
  });
}
