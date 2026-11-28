import { defineConfig, devices } from "@playwright/test";
import { E2E_PORT } from "./e2e/db/env";

const baseURL = `http://127.0.0.1:${E2E_PORT}`;

/**
 * Chromium end-to-end tests against a production Next server.
 *
 * `pnpm test:e2e` starts this. The server is not part of `pnpm build`,
 * because Vercel cannot launch a browser. {@link globalSetup} deletes
 * `data/e2e.db`, applies the Drizzle migrations, loads a fixture set, then
 * starts the server. Playwright's webServer hook is intentionally unused:
 * it would boot the app before that reset.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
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
