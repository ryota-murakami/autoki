import { resetE2eDatabase } from "../e2e/db/reset";

/**
 * Reset the E2E file without starting Playwright.
 *
 * `pnpm e2e:db:reset` runs this when someone wants the same database the
 * suite uses. {@link resetE2eDatabase} deletes the file, applies Drizzle
 * migrations, and inserts the `E2E_FIXTURE` set.
 */
resetE2eDatabase().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
