# Testing

`pnpm test` is the node:test unit suite under `src/lib`. `pnpm test:e2e` is Playwright in Chromium. E2E is not part of `pnpm build`, because a Vercel build cannot launch a browser.

When you fix a bug, add a regression test under `e2e/` or next to the unit tests in `src/lib/`. When you change a feature, add an E2E test for the most important user action before widening coverage.

## E2E database

Development uses a local libsql file, `file:./data/autoki.db`, when `TURSO_DATABASE_URL` is unset. There is no Docker database and no `turso dev` process. E2E uses the same kind of database: a real libsql file at `data/e2e.db`, the Drizzle schema in `src/lib/db/schema.ts`, and the SQL in `drizzle/`.

Do not point E2E at production Turso. Do not replace the database with an in-memory client, a stub, or a mock. The Playwright process opens the file, and the Next server reads that same file.

`pnpm test:e2e` resets the file before the server starts:

1. Delete `data/e2e.db` and its journal, WAL, and shared-memory sidecars.
2. Apply `drizzle/` with the Drizzle migrator.
3. Insert the fixture set selected by `E2E_FIXTURE` (default `baseline`).
4. Build and start `next start` on port 43123.

The server is started from `e2e/global-setup.ts` after that reset. Playwright's `webServer` hook runs before global setup, so it is not used.

`pnpm e2e:db:reset` runs the same reset without Playwright. Use it to reproduce a failure by hand. `E2E_FIXTURE=crowd pnpm e2e:db:reset` loads the larger set.

Port 43123 is also `npm run dev`. Stop the dev server before E2E, or the suite refuses to start.

Specs create events by using the pages. They do not insert rows to skip a step. Fixtures are only the prerequisite data. Open those rows in the browser, as `e2e/fixture-results.spec.ts` does. Titles in fixtures and in specs start with `[test]`, and specs open pages with `?internal=1`, so analytics rows stay internal. The file never leaves the machine.

## Fixture sets

Sets live in `e2e/fixtures/` and are registered in `e2e/fixtures/index.ts`.

| `E2E_FIXTURE` | Rows |
| --- | --- |
| `baseline` (default) | One event, `e2eFixEvt01`, with two answers |
| `crowd` | The baseline event, plus 20 events with 30 answers each |

Add a set by putting a `FixtureSet` in a new file and adding a key to the registry. A reset with the same name inserts the same ids, titles, slot JSON, and timestamps.
