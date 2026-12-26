import { expect, test } from "./fixtures/coverage";
import { indexableRoutes } from "../src/lib/i18n/paths";
import { publicPageEntries } from "../src/lib/public-pages";
import {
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

/**
 * Sitemap path to the stay-matrix kind.
 *
 * A path shape the matrix does not know becomes `unknown` and fails the check.
 * Korean-only guides stay `use-case` here; the exact URL is checked separately.
 *
 * @param pathname - Path from {@link publicPageEntries}.
 * @returns The kind a stay page must cover.
 */
function kindOfSitemapPath(pathname: string): string {
  if (pathname === "/" || pathname === "/en" || pathname === "/ko") return "home";
  if (pathname === "/create" || pathname === "/en/create" || pathname === "/ko/create") return "create";
  if (pathname === "/demo" || pathname === "/en/demo" || pathname === "/ko/demo") return "demo";
  if (pathname === "/jisa" || pathname === "/en/time-difference") return "time-index";
  if (pathname === "/jisa/keisan" || pathname === "/en/meeting-planner") return "planner";
  if (pathname === "/tsukaikata" || pathname === "/en/use-cases" || pathname === "/ko/use-cases") {
    return "use-index";
  }
  if (pathname === "/hikaku" || pathname === "/en/alternatives" || pathname === "/ko/alternatives") {
    return "compare-index";
  }
  if (
    pathname.startsWith("/tsukaikata/")
    || pathname.startsWith("/en/use-cases/")
    || pathname.startsWith("/ko/use-cases/")
  ) {
    return "use-case";
  }
  if (
    pathname.startsWith("/hikaku/") ||
    pathname.startsWith("/en/alternatives/") ||
    pathname.startsWith("/ko/alternatives/")
  ) {
    return "compare";
  }
  if (pathname.startsWith("/jisa/") || pathname.startsWith("/en/time-difference/")) return "time-pair";
  if (pathname === "/blog" || pathname === "/en/blog") return "blog-index";
  if (pathname.startsWith("/blog/") || pathname.startsWith("/en/blog/")) return "blog-post";
  return "unknown";
}

/** Fails when a published sitemap URL has no stay page of that kind. */
export function registerKindTest(): void {
  test("covers every sitemap route kind", () => {
    // Arrange — the pages the sitemap actually emits, not a hand-written kind list
    const published = publicPageEntries("https://autoki.app", new Date("2026-11-15T00:00:00.000Z")).map(
      (entry) => new URL(entry.url).pathname,
    );
    const kinds = new Set(pages.map((page) => page.kind));

    // Assert
    for (const pathname of published) {
      const kind = kindOfSitemapPath(pathname);
      expect(kind, pathname).not.toBe("unknown");
      expect(kinds.has(kind), `${pathname} ${kind}`).toBe(true);
    }
    for (const route of indexableRoutes()) {
      // A Korean-only guide is its own URL. One shared use-case row does not cover it.
      if (route.ko && !route.ja && !route.en) {
        expect(pages.some((page) => page.pathname === route.ko), route.ko).toBe(true);
      }
    }
  });
}
