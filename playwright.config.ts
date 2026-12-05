import { defineConfig, devices } from "@playwright/test";
import { e2ePort } from "./e2e/db/env";

const parallel = Boolean(process.env.E2E_PARALLEL_MODE);
const port = e2ePort();
const baseURL = `http://localhost:${port}`;
const workers = process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 1;

/**
 * Chromium end-to-end tests against a production Next server.
 *
 * `pnpm test:e2e` starts the parallel orchestrator, which sets
 * `E2E_PARALLEL_MODE` and one port per worker. A serial run uses
 * {@link globalSetup}, which deletes the libsql file, applies the Drizzle
 * migrations, loads a fixture set, then starts the server. Playwright's
 * webServer hook is intentionally unused: it would boot the app before
 * that reset.
 *
 * Visual specs live under `e2e/visual` and use `playwright.visual.config.ts`.
 *
 * `fullyParallel` runs tests inside one file on separate workers. The
 * locale stay matrix depends on that. Do not add a project per language:
 * a project would rerun every spec. Workers come from `E2E_WORKERS`.
 * `scripts/e2e-parallel.sh` uses 4 shards × 4 workers. Each worker has
 * its own port and its own libsql file. 24 slots crashed Chromium on
 * this machine, so the cap stays 16.
 */
export default defineConfig({
  testDir: "./e2e",
  testIgnore: ["**/visual/**"],
  // Shards share a machine. A shared test-results directory deletes traces
  // out from under another worker.
  outputDir: `test-results/shard-${process.env.SHARD_INDEX || "serial"}`,
  globalSetup: parallel ? undefined : "./e2e/global-setup.ts",
  fullyParallel: true,
  workers: Number.isInteger(workers) && workers > 0 ? workers : 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["blob", { outputDir: `blob-report/shard-${process.env.SHARD_INDEX || "1"}` }],
    [
      "html",
      {
        open: "never",
        outputFolder: parallel
          ? `playwright-report/shard-${process.env.SHARD_INDEX || "1"}`
          : "playwright-report",
      },
    ],
  ],
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    viewport: { width: 1280, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        locale: "ja-JP",
        timezoneId: "Asia/Tokyo",
        viewport: { width: 1280, height: 900 },
      },
    },
  ],
});
