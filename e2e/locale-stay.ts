import type { Frame, Page, Request } from "@playwright/test";
import { expect } from "./fixtures/coverage";

/** Page time the address must keep. Matches the 12/4 report (~1.6s) with margin. */
const STAY_MS = 3_000;

/**
 * Install the Playwright clock before the first navigation of a stay test.
 *
 * `page.clock` is per BrowserContext. `install()` hooks `Date`,
 * `setTimeout`, and `requestAnimationFrame` for every later document in
 * that context. Calling it after `goto` leaves timers that already
 * scheduled on the native clock unhooked, so the stay check would miss
 * them. The create flow calls this too: a 3s jump does not change the
 * calendar day the form defaults to.
 *
 * @param page - The test page. Its context must not have navigated yet.
 * @returns Nothing. The clock runs in real time until `fastForward`.
 *
 * @example
 * ```ts
 * await installStayClock(page);
 * await page.goto("/create?internal=1");
 * await expectLocaleSteady(page, "/create", "ja", "http://localhost:43123");
 * ```
 */
export async function installStayClock(page: Page): Promise<void> {
  await page.clock.install();
}

/**
 * Origin of this Playwright worker's Next server.
 *
 * `scripts/e2e-parallel.sh` gives each worker its own port. A cookie set
 * on the shard's worker-0 port is not sent by the other workers, because
 * cookies are port-specific. Callers pass the fixture `baseURL`.
 *
 * @param baseURL - `http://localhost:<port>` from the coverage fixture.
 * @returns The same origin, for `context.addCookies({ url })`.
 * @throws When Playwright was started without `use.baseURL`.
 *
 * @example
 * ```ts
 * await page.context().addCookies([
 *   { name: "NEXT_LOCALE", value: "ko", url: workerOrigin(baseURL) },
 * ]);
 * ```
 */
export function workerOrigin(baseURL: string | undefined): string {
  if (!baseURL) {
    throw new Error("Playwright baseURL is required so NEXT_LOCALE is stored on this worker's port");
  }
  return baseURL;
}

/**
 * Assert the address and `<html lang>` do not change for 3 seconds of page time.
 *
 * Called after `goto` has settled, including a redirect that already
 * happened during that `goto`. A `framenavigated` listener is attached
 * only for the jump, so the load itself is not a failure.
 * `page.clock.fastForward` is Playwright's laptop-lid jump: timers that
 * are due inside the 3 seconds fire once, and animation frames are not
 * spun. `expect.poll` is not used here. It resolves on the first match,
 * so it cannot prove the address held for the whole interval.
 *
 * @param page - Page whose clock was installed before navigation.
 * @param pathname - Path that must still be showing, such as `/create`.
 * @param lang - `lang` on `<html>`: `ja`, `en`, or `ko`.
 * @param origin - This worker's origin. A same path on another host fails.
 * @returns Nothing. Throws when the URL or `lang` changes.
 * @throws When `fastForward` runs without `installStayClock`, or when a
 *   main-frame navigation leaves `pathname`.
 *
 * @example
 * ```ts
 * await expectLocaleSteady(page, "/ko/create", "ko", "http://localhost:43123");
 * ```
 */
export async function expectLocaleSteady(
  page: Page,
  pathname: string,
  lang: "ja" | "en" | "ko",
  origin: string,
): Promise<void> {
  const samePlace = (url: URL) => url.origin === origin && url.pathname === pathname;

  await expect(page).toHaveURL(samePlace);
  await expect(page.locator("html")).toHaveAttribute("lang", lang);

  const moves: string[] = [];
  let inFlight = 0;
  const onNavigate = (frame: Frame) => {
    // Only the document the visitor is looking at. Iframes do not change the address bar.
    if (frame !== page.mainFrame()) return;
    let next = frame.url();
    try {
      const url = new URL(frame.url());
      next = url.origin === origin ? url.pathname : `${url.origin}${url.pathname}`;
    } catch {
      // A non-URL frame url is itself a rewrite we want to see in the failure.
    }
    if (next !== pathname) moves.push(next);
  };
  const isDocument = (request: Request) =>
    request.isNavigationRequest() && request.frame() === page.mainFrame();
  const onRequest = (request: Request) => {
    if (isDocument(request)) inFlight += 1;
  };
  const onSettled = (request: Request) => {
    if (isDocument(request)) inFlight -= 1;
  };

  page.on("framenavigated", onNavigate);
  page.on("request", onRequest);
  page.on("requestfinished", onSettled);
  page.on("requestfailed", onSettled);
  try {
    // 3s of page time. Due timers fire once. This is not a wall-clock sleep.
    await page.clock.fastForward(STAY_MS);
    // location.href from that timer is issued after fastForward returns.
    // Wait on the real clock so the listener can see the commit.
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (inFlight > 0 && moves.length === 0) {
      await page.waitForEvent("framenavigated", { timeout: 5_000 });
    }
  } finally {
    page.off("framenavigated", onNavigate);
    page.off("request", onRequest);
    page.off("requestfinished", onSettled);
    page.off("requestfailed", onSettled);
  }

  expect(moves).toEqual([]);
  await expect(page).toHaveURL(samePlace);
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
}
