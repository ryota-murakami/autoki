import { defineConfig, devices } from "@playwright/test";
import { VISUAL_PORT } from "./e2e/visual/server";

const workers = process.env.E2E_VISUAL_WORKERS ? Number(process.env.E2E_VISUAL_WORKERS) : 4;

/**
 * Visual regression against the frozen fixture server.
 *
 * `pnpm test:visual` uses this file, not `playwright.config.ts`. Baselines
 * live under `e2e/visual/__screenshots__/linux/` and match Chrome for Testing
 * launched by Playwright on Linux. See AGENTS.md before updating them.
 */
export default defineConfig({
  testDir: "./e2e/visual",
  globalSetup: "./e2e/visual/global-setup.ts",
  fullyParallel: true,
  workers: Number.isInteger(workers) && workers > 0 ? workers : 4,
  retries: 0,
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report-visual" }],
  ],
  expect: {
    timeout: 15_000,
    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
      scale: "css",
      threshold: 0.2,
      maxDiffPixels: 0,
      stylePath: "./e2e/visual/screenshot.css",
      pathTemplate: "{testDir}/__screenshots__/{platform}/{projectName}/{testFilePath}/{arg}{ext}",
    },
  },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${VISUAL_PORT}`,
    browserName: "chromium",
    headless: true,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    deviceScaleFactor: 1,
    colorScheme: "light",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: {
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        isMobile: false,
        hasTouch: false,
      },
    },
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
