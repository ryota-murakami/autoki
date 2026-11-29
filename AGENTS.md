<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Blog posts and IndexNow

After a diary post is live on `https://autoki.app`, submit the new URLs. Do not call this from a Vercel build or a preview deployment.

```bash
npm run indexnow -- https://autoki.app/blog/YYYY-MM-DD-slug https://autoki.app/en/blog/YYYY-MM-DD-slug
```

`200` or `202` means IndexNow accepted the list. The whole sitemap is `npm run indexnow` with no arguments.

## Tests

`pnpm test` is the node:test unit suite. `pnpm test:e2e` runs Playwright in Chromium. It is not part of `pnpm build`, because a Vercel build cannot launch a browser. Details are in `docs/testing.md`.

E2E uses a real local libsql file, the Drizzle schema, and the migrations in `drizzle/`. Do not mock the database, do not use an in-memory client, and do not connect E2E to production Turso. `pnpm test:e2e` is 4 shards × 4 workers. Each worker resets its own `data/e2e-shard-N-wM.db`, applies the migrations, loads the `E2E_FIXTURE` set (`baseline` or `crowd`), and starts `next start` on its own port. `pnpm test:e2e:serial` uses `data/e2e.db` on port 43123. `pnpm e2e:db:reset` does the reset alone. Specs must create data through the browser or the HTTP API. Fixtures are only prerequisite rows. Pages use `?internal=1`. Event titles start with `[test]`.

Coverage is on by default. The HTML report is `coverage-e2e/istanbul/index.html`. `coverage-e2e/gaps.md` lists client files under 100% and the server files left out. The denominator is a module whose first statement is `'use client'`, plus every module that file imports by value (`import type` does not count). Chromium is the numerator. A client file the browser never loaded stays in the total at zero. Do not add `v8 ignore` to raise the number, and do not collect `NODE_V8_COVERAGE` during `next build` or `next start`. `E2E_COVERAGE=1` is the only build that turns minify off and emits browser source maps. Vercel does not set it. Client maps are sectioned; `scripts/e2e-browser-coverage.mjs` flattens them and counts a branch when the mapped column ran.

Out of the total, in `e2e/coverage.config.mjs` and here:

- Server Components (`src/app/**/page.tsx`, `layout.tsx`, `not-found.tsx`, and server views such as `src/components/site-frame.tsx`). They render on the server. A client child is counted on its own file.
- Route handlers (`src/app/**/route.ts`). A browser visit does not execute the module.
- Static generation: blog pages and their renderer (`src/lib/blog`, `src/components/blog` except the client share button), `llms.txt`, the sitemap, robots, the manifest, Open Graph images, and guide copy or metadata the browser bundle does not import. That code runs at `next build` or in a server render.
- `src/lib/db`. The browser never imports libsql.
- `src/lib/analytics.ts`, `src/lib/analytics-aggregate.ts`, and `src/lib/analytics-types.ts`. Aggregation runs in route handlers. The browser tracker `src/lib/analytics-client.ts` stays in.
- `src/lib/indexnow.ts` and `scripts/indexnow.ts`. IndexNow is the manual CLI. The E2E server never calls it.
- `src/app/fonts.ts`. Next inlines the font module at build. It has no browser path.
- `src/proxy.ts`, `src/lib/www-redirect.ts`, and `src/lib/glued-path.ts`. Host canonicalization runs before the page.
- `content/blog/**/*.md` and `*.mdx`. One file is one post. Tests open `/blog`, `/en/blog`, `/blog/2026-10-22-hello`, and `/en/blog/2026-10-22-hello`. They do not open the other posts. Korean has no diary, so `/ko/blog` is not a page.
- Next's generated route entries (`*.js`, `*.mjs` next to a route), `*.d.ts`, and type-only modules such as `src/lib/alternatives/types.ts`. The browser bundle erases them.

One example of each guide template is the case: the meeting-planner index, one city pair, one use-case, and one comparison. Do not walk every city, use case, or comparison to raise a number. The client tool and the clocks stay in the total because the browser runs them.

These stay in the client total, and a browser run will not finish them:

- `src/lib/created-events.ts` branches that need `localStorage` to throw, a stored blob over the size cap, or an aborted fetch in `src/components/create-recent-copy.tsx`. The visit that creates an event and opens it again from `/create` is the case.
- Create double-submit is the flight in `src/lib/create-flight.ts`. The server replay helper is not in the client graph.
- Confirm, edit, and create branches that need the API to throw or the database file to be locked. The screen states are the missing key, the wrong key, the empty grid, the decided-time results, and the confirm/clear buttons.

Visual baselines are Linux + Chromium only: Playwright 1.65.1, Chrome for Testing 159.0.8154.6, snapshots under `e2e/visual/__screenshots__/linux/`. Desktop is 1440×900 and mobile is 390×844. The visual server uses `data/e2e-visual.db`, port 43223, and a frozen clock at `2026-11-15T00:00:00.000Z`. Do not mock API responses for screenshots. `pnpm test:visual` fails when `process.platform` is not `linux`. The visual suite still uses one file, `data/e2e-visual.db`, with 4 workers. The functional suite gives every worker its own libsql file.

Before pushing `main`, run `pnpm test:visual` (or `pnpm release:check`) on Linux. Open `playwright-report-visual/index.html` when it fails. If every diff is an intended UI change, run `pnpm test:visual:update`, commit the new WebP files, and push. If any diff is not intended, do not update the baselines and do not push.

When you fix a bug, add a regression test under `e2e/` or next to the unit tests in `src/lib/`. When you change a feature, add an E2E test for the most important user action before widening coverage. 回答直後の作成導線はスクロールなしで見える位置を守る（成長施策・E2E で担保）。
