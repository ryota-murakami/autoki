import { expect, test } from "./fixtures/coverage";
import { expectLocaleSteady, installStayClock, workerOrigin } from "./locale-stay";
import { registerKindTest, registerStayTests, stayPart } from "./locale-stay-register";

/**
 * Slow 3s stays for visitors 0, 4, 8, ...
 *
 * Playwright gives each shard a contiguous slice of the test list. This
 * file sits before `locale-mix-2-regression`, so the slice includes both
 * the snapshot GETs and these browser checks.
 */
test.describe.configure({ mode: "parallel" });

registerKindTest();
registerStayTests(stayPart(0));

test("a timer that leaves the page during the 3s fails the stay check", async ({ page, baseURL }) => {
  // Arrange — the document redirects itself one second of page time later
  await page.route("**/*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: '<!doctype html><html lang="ja"><body><script>setTimeout(function(){location.href="/ko"},1000)</script></body></html>',
    });
  });
  await installStayClock(page);
  await page.goto("/stay-timer-probe?internal=1");

  // Act / Assert — fastForward must observe the navigation, not return before it commits
  await expect(expectLocaleSteady(page, "/stay-timer-probe", "ja", workerOrigin(baseURL))).rejects.toThrow();
});
