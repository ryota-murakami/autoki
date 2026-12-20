# Testing

`pnpm test` is Vitest (`vitest run --coverage`) for server TypeScript. Thresholds are 100% lines, branches, functions, and statements. `pnpm build` is `next build`. Vercel runs that and does not run Vitest. The suite runs in the CI `unit` job and in `pnpm release:check`. `pnpm test:e2e` is Playwright in Chromium. E2E is not part of `pnpm build`, because a Vercel build cannot launch a browser. `pnpm test:visual` is the screenshot suite. It is also outside `pnpm build`.

When you fix a bug, add a regression test under `e2e/` or next to the unit tests in `src/lib/`. When you change a feature, add an E2E test for the most important user action before widening coverage.

## E2E database

Development uses a local libsql file, `file:./data/autoki.db`, when `TURSO_DATABASE_URL` is unset. There is no Docker database and no `turso dev` process. E2E uses the same kind of database: a real libsql file at `data/e2e.db`, the Drizzle schema in `src/lib/db/schema.ts`, and the SQL in `drizzle/`.

Do not point E2E at production Turso. Do not replace the database with an in-memory client, a stub, or a mock. The Playwright process opens the file, and the Next server reads that same file.

`pnpm test:e2e` runs `scripts/e2e-parallel.sh`. The script builds once with `E2E_COVERAGE=1` (source maps for this build only; Vercel does not set that), then for each shard worker:

1. Delete `data/e2e-shard-N-wM.db` and its journal, WAL, and shared-memory sidecars.
2. Apply `drizzle/` with the Drizzle migrator.
3. Insert the fixture set selected by `E2E_FIXTURE` (default `baseline`).
4. Start `next start` on that worker's port with `E2E_SKIP_BUILD=1`.
5. Run `playwright test --shard=N/total` with one worker per server.

gitbox starts one Postgres and one PostgREST per shard (the script default is 12) and keeps Playwright at 1 worker, because those workers would share a database. libsql is embedded, so a separate file is that same isolation. A `sqld` process per worker would spend RAM the browsers need, and it would not isolate any better than the file. The default here is 4 shards and 4 workers, 16 files, ports `43123` upward. `pnpm test:e2e -- --shards 2 --workers 2` changes the count. `pnpm test:e2e:serial` is one server on port 43123 and `data/e2e.db`, started from `e2e/global-setup.ts`. Playwright's `webServer` hook runs before global setup, so it is not used.

On this 4-CPU VM, 16 files finished with every test passing. 24 files ran once, then a second 24-file run crashed Chromium pages (`Page crashed`) with about 255MB available. 32 files made the cgroup OOM killer take Chrome and Node while the browsers were starting. That is why the default stops at 16. More files also got slower: 4 files took about 70s, 16 files about 91s, 24 files about 118s, with coverage off and the build skipped.

`pnpm e2e:db:reset` runs the same reset without Playwright. Use it to reproduce a failure by hand. `E2E_FIXTURE=crowd pnpm e2e:db:reset` loads the larger set. `E2E_DB_FILE=e2e-visual.db`, `e2e-shard-1.db`, or `e2e-shard-1-w0.db` picks another allowed file.

The only external call that has a rate limit is IndexNow (`https://api.indexnow.org/indexnow`), and only `npm run indexnow` makes it. The E2E server does not call it, so the suite does not mock it. First-party `/api/*` routes and the database stay real.

Port 43123 is also `npm run dev`. Stop the dev server before E2E, or the suite refuses to start. Worker 0 of shard 1 uses that port. Later workers use 43124 and up. The visual server uses 43223, which these ports do not reach at the default size.

Specs create events by using the pages or `POST /api/events`. They do not insert rows to skip a step. The browser's rate-limit address is shared, and create allows 10 requests a minute, so extra events in `e2e/api.spec.ts` send a distinct `x-forwarded-for`. Fixtures are only the prerequisite data. Open those rows in the browser, as `e2e/fixture-results.spec.ts` does. Titles in fixtures and in specs start with `[test]`, and specs open pages with `?internal=1`, so analytics rows stay internal. The file never leaves the machine.

## Coverage

`pnpm test` collects V8 coverage for the server code Playwright cannot execute. The include list is built in `vitest.config.ts`: `src/lib`, `src/app`, and `src/components`, plus `src/proxy.ts`, skipping tests, `*.d.ts`, type-only files, and any file whose first statement is `'use client'`. Diary markdown under `content/blog` is not in that list. The two type-only files are `src/lib/alternatives/types.ts` and `src/lib/occasions/types.ts`. `next/font/google` and `next/font/local` are aliased to the shims in `src/test/`, because Next compiles the real modules and Vitest only needs the CSS variable those calls return. A miss under the 100% thresholds fails the process. The database is a real libsql client. A unit test may pass `url: ":memory:"` to `setDbClientForTests`. That is still libsql, not a mock. E2E does not use `:memory:`.

A Server Component is an async function. Vitest imports the page and calls it with `params` and `searchParams`, then asserts the metadata and the props on the element it returns. Playwright does not run that function. Chromium's V8 coverage is the client bundle only. The server has already rendered the component to HTML and an RSC payload before the browser evaluates any script, so a page that looks right can still leave the Server Component at zero in `coverage-e2e/`. The E2E assertion and the visual screenshot are the check for that HTML. There is no `'use server'` file. Writes go through route handlers, which Vitest covers with the same libsql client.

`pnpm test:e2e` collects V8 coverage from Chromium. The report keeps client modules only: `'use client'` files and the modules they import. Server Components, route handlers, static generation, the database, and server analytics are excluded in `e2e/coverage.config.mjs`. `next build` does not record coverage. `scripts/e2e-next-build.mjs` still builds with `E2E_COVERAGE=1` so client source maps exist and minify stays off. After Playwright exits, `scripts/e2e-coverage-report.mjs` writes `coverage-e2e/`. Open `coverage-e2e/istanbul/index.html`. `coverage-e2e/gaps.md` lists the excluded server files and the client files under 100%.

`E2E_COVERAGE=1` is set only for that build. It turns on `productionBrowserSourceMaps` and `experimental.turbopackSourceMaps`, and it turns minify, scope hoisting, and export mangling off. Vercel does not set `E2E_COVERAGE`, so the production build stays minified. A full page load clears Chromium's V8 counters. `e2e/fixtures/coverage.ts` snapshots coverage before each `page.goto` and writes the pieces as one file. A client-side URL change stays in the open collection. Client source maps are sectioned. `scripts/e2e-browser-coverage.mjs` flattens them with `AnyMap` and marks a branch when a mapped column sits in a V8 range. A source path inside `node_modules` is not application code, even when it contains `src/lib`. Nothing is marked `v8 ignore` to hide a miss. Set `E2E_COVERAGE=0` to skip the files. The visual suite does not collect them and does not reuse this unminified build.

`e2e/coverage.config.mjs` is the exclusion list, and the same reasons are in `AGENTS.md`. Diary files under `content/blog` stay out. Server Components, route handlers, static generation, the database client, server analytics, the host proxy, IndexNow, and `src/app/fonts.ts` stay out. The browser tracker and the client guide tools stay in. Tests open the Japanese index, the English index, and `2026-10-22-hello` in each language. Guide catalogs open the index and one example, not every slug. Client branches that need a throwing `localStorage`, an oversized recent-copy blob, or an aborted fetch stay in the total. They are not given a test whose only job is to move the number.

## Visual regression

`pnpm test:visual` uses `playwright.visual.config.ts` and `expect(page).toHaveScreenshot()`. The resting pages are `VISUAL_PAGE_PATHS` in `e2e/screens.ts`: home and demo in each locale, one example of each guide template, the diary indexes, and `2026-10-22-hello` in Japanese and English. It does not mock API responses. It resets `data/e2e-visual.db`, starts `next start` on port 43223, and freezes `Date` at `2026-11-15T00:00:00.000Z` in the server and in the browser. The same flag, `E2E_FREEZE_TIME=1`, is present while `next build` generates static pages. Time-difference articles call `timeDiffInstant()` and quote `2026-11-29T00:00:00.000Z`, the Japan-time date already in the screenshots (`2026年11月29日`). The home "3 steps" figure calls `demoPreviewNow()` and uses `2026-11-15T00:00:00.000Z`, the same evenings `/demo` paints under the frozen browser clock. Every other page still calls `new Date()` during the build, so the English home season stays on the wall clock the baselines were taken with. Production does not set the flag. Live clocks (`data-testid="live-clocks"`) and the share URL text (`[data-share-url]`, `[data-results-url]`) are masked. `e2e/visual/screenshot.css` disables animation and keeps sticky boxes in normal flow so a full-page shot does not paint the header twice. The create form's offscreen submit bar is not observed during a shot, because scrolling the page to stitch it would mount the bar halfway through. Screenshots wait for `document.fonts.ready`. Projects are desktop 1440×900 and mobile 390×844. The default is 4 workers. This VM has 4 CPUs; 4 workers finished a clean compare, and more workers than CPUs were not used.

Baselines are committed under `e2e/visual/__screenshots__/linux/`. They match this Linux image and Playwright's Chrome for Testing (Playwright 1.65.1, Chromium 159.0.8154.6). `pnpm test:visual` fails on any other OS instead of writing a new tree. `maxDiffPixels` is 0.

| Command | What it does |
| --- | --- |
| `pnpm test:visual` | Compare. Does not update baselines |
| `pnpm test:visual:init` | Write baselines that are missing |
| `pnpm test:visual:update` | Replace baselines that differ |
| `pnpm test:visual:report` | Open `playwright-report-visual/index.html` |
| `pnpm release:check` | Typecheck, lint, Vitest coverage, then the visual compare |

Before pushing `main`, run `pnpm test:visual` on Linux. If the HTML report shows a diff, open `playwright-report-visual/index.html` and look at every image. Update baselines with `pnpm test:visual:update` and commit them only when every diff is an intended change. If any diff is not intended, do not update and do not push.

## CI

`.github/workflows/e2e.yml` runs four shards on `ubuntu-latest`, four workers per job. Each worker has its own `data/e2e-shard-N-wM.db` and its own `next start`. The job uploads the blob report and the coverage inputs, then the merge job builds the HTML report and the coverage report. The same workflow's `unit` job runs typecheck, lint, and `npm test`, which is Vitest with the 100% coverage thresholds. `pnpm build` and the Vercel build command are `next build` only. It follows the same shape as the gitbox workflow: matrix shard, blob artifact, merge job. It does not start Supabase or Docker. A new push to the same ref cancels the run still in progress. A commit that only touches `*.md` or `docs/` does not start the workflow. Jobs install with `npm ci` from `package-lock.json` and cache that npm directory. The e2e jobs also cache the Playwright Chromium build for the installed `@playwright/test` version. The merge job does not install a browser.

## Fixture sets

Sets live in `e2e/fixtures/` and are registered in `e2e/fixtures/index.ts`.

| `E2E_FIXTURE` | Rows |
| --- | --- |
| `baseline` (default) | `e2eFixEvt01` with two answers, plus read-only rows for an empty grid, a confirmed time, attendance, maybe on and off, settings, answering, and slot edits |
| `crowd` | The baseline rows, plus 20 events with 30 answers each |

Add a set by putting a `FixtureSet` in a new file and adding a key to the registry. A reset with the same name inserts the same ids, titles, slot JSON, and timestamps.
