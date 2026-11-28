import { defineConfig, devices } from "@playwright/test";

const PORT = 43123;
const baseURL = `http://127.0.0.1:${PORT}`;

/**
 * Chromium end-to-end tests against a production Next server.
 *
 * `pnpm test:e2e` starts this. The server is not part of `pnpm build`,
 * because Vercel cannot launch a browser. The database is a local libsql
 * file, and `?internal=1` marks the visit the way a review session does.
 */
export default defineConfig({
  testDir: "./e2e",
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
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: `${baseURL}/create?internal=1`,
    timeout: 600_000,
    reuseExistingServer: false,
    env: {
      TURSO_DATABASE_URL: "file:./data/e2e.db",
      TURSO_AUTH_TOKEN: "",
    },
  },
});
