import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { test as base, expect, type Page, type TestInfo } from "@playwright/test";

/**
 * Whether this run stores V8 coverage from the browser.
 *
 * `pnpm test:e2e` leaves this on. Set `E2E_COVERAGE=0` to skip the files.
 * The visual suite does not import this fixture, so it never writes them.
 */
const collect = process.env.E2E_COVERAGE !== "0";

const tracked = new Set<Page>();

/**
 * Directory of per-test browser coverage JSON.
 *
 * The auto fixture and {@link flushTracked} write here. The merge script
 * reads the directory after the server has exited.
 *
 * @returns Absolute or cwd-relative path from `E2E_BROWSER_COVERAGE_DIR`.
 */
export function coverageDir(): string {
  return (
    process.env.E2E_BROWSER_COVERAGE_DIR ??
    path.join(process.cwd(), "coverage-raw", "browser")
  );
}

/**
 * Start JS coverage on a page the default `page` fixture did not open.
 *
 * Guest browsers in the schedule specs call this before navigation. The
 * fixture flushes whatever is still open when the test returns. Call
 * {@link flushTracked} before `page.close()` so a closed page is not dropped.
 *
 * @param page - Chromium page. Other browsers ignore the V8 API.
 */
export async function trackPage(page: Page): Promise<void> {
  if (!collect || tracked.has(page)) return;
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
  tracked.add(page);
}

/**
 * Write coverage for tracked pages and forget them.
 *
 * The auto fixture calls this with no page after the test, which flushes
 * whatever is still open. Specs that close a guest page pass that page so
 * the organizer page keeps collecting.
 *
 * @param testInfo - Current test, used only to name the file.
 * @param only - When set, flush this page and leave the others tracking.
 */
export async function flushTracked(testInfo: TestInfo, only?: Page): Promise<void> {
  if (!collect || tracked.size === 0) return;
  const dir = coverageDir();
  await mkdir(dir, { recursive: true });
  const pages = only ? (tracked.has(only) ? [only] : []) : [...tracked];
  for (const page of pages) tracked.delete(page);
  if (pages.length === 0) return;
  let index = 0;
  for (const page of pages) {
    try {
      const js = await page.coverage.stopJSCoverage();
      const safe = testInfo.testId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 48);
      const file = path.join(
        dir,
        `${process.env.SHARD_INDEX ?? "0"}-w${testInfo.workerIndex}-${safe}-${index}.json`,
      );
      index += 1;
      // Empty pages still count: the report merge ignores zero-function files.
      if (js.length > 0) await writeFile(file, JSON.stringify(js));
    } catch {
      // The page was closed before the flush. Its bytes are already gone.
    }
  }
}

/**
 * Chromium tests that record browser coverage for the monocart report.
 *
 * Specs import `test` from here instead of `@playwright/test`. The fixture
 * starts before the test body, including the first `goto`.
 */
export const test = base.extend<{ autoCoverage: void }>({
  // Each Playwright worker talks to its own Next server. The orchestrator
  // binds that server to `E2E_PORT + parallelIndex` and to its own libsql file.
  baseURL: async ({}, run, testInfo) => {
    const origin = Number(process.env.E2E_PORT ?? "43123");
    // parallelIndex is 0..workers-1 and stays with the worker for its lifetime.
    await run(`http://127.0.0.1:${origin + testInfo.parallelIndex}`);
  },
  autoCoverage: [
    async ({ page }, run, testInfo) => {
      await trackPage(page);
      try {
        await run();
      } finally {
        await flushTracked(testInfo);
      }
    },
    { scope: "test", auto: true },
  ],
});

export { expect };
