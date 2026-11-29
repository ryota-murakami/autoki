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

Coverage is on by default. The HTML report is `coverage-e2e/istanbul/index.html`. `coverage-e2e/gaps.md` lists files under 100%. Do not add `v8 ignore` to raise the number. The E2E `next build` runs under `NODE_V8_COVERAGE` and that prerender is merged with the `next start` servers, so a static page counts. `E2E_COVERAGE=1` is the only build that turns minify off and emits browser and server source maps. Vercel does not set it. Client maps are sectioned; `scripts/e2e-browser-coverage.mjs` flattens them and counts a branch when the mapped column ran. Those branch rows replace the server map when they saw more arms.

Out of the total, in `e2e/coverage.config.mjs` and here:

- `content/blog/**/*.md` and `*.mdx`. One file is one post. The frontmatter and the markdown body are per-article data. The parser, the loader, the feed, the article chrome, and the prose renderer stay in. Tests open `/blog`, `/en/blog`, `/blog/2026-10-22-hello`, and `/en/blog/2026-10-22-hello`. They do not open the other posts, and they do not walk every city pair, use case, or comparison.
- Next's generated route entries (`*.js`, `*.mjs` next to a route). The `.tsx` files that define icons, the manifest, robots, and the sitemap stay in.
- Type-only modules: `src/lib/alternatives/types.ts`, `src/lib/occasions/types.ts`, and `*.d.ts`.
- `src/lib/indexnow.ts` and `scripts/indexnow.ts`. IndexNow is the manual CLI. The E2E server never calls it.
- `src/app/fonts.ts`. Next inlines the font module at build. It has no request path.

These stay in the total, and a browser run will not finish them:

- `src/lib/created-events.ts` branches that need `localStorage` to throw, a stored blob over the size cap, or an aborted fetch. The visit that creates an event and opens it again from `/create` is the case.
- `src/lib/www-redirect.ts` branches other than the one `www.autoki.app` request. The suite host is `127.0.0.1`. Preview hosts, `/api`, and IPv6 are unit-tested.
- Extra bot `User-Agent` shapes. One Googlebot request is the E2E case. The classifier table is unit-tested.
- `src/lib/create-idempotency.ts` replay. The form swallows a second click before a second POST. The key parser is unit-tested.
- Meeting-planner, comparison, and use-case copy for cities and products the suite does not open. One example of each template is the case.
- Confirm, edit, and create branches that need the API to throw or the database file to be locked. The screen states are the missing key, the wrong key, the empty grid, the decided-time results, and the confirm/clear buttons.

Visual baselines are Linux + Chromium only: Playwright 1.65.1, Chrome for Testing 159.0.8154.6, snapshots under `e2e/visual/__screenshots__/linux/`. Desktop is 1440×900 and mobile is 390×844. The visual server uses `data/e2e-visual.db`, port 43223, and a frozen clock at `2026-11-15T00:00:00.000Z`. Do not mock API responses for screenshots. `pnpm test:visual` fails when `process.platform` is not `linux`. The visual suite still uses one file, `data/e2e-visual.db`, with 4 workers. The functional suite gives every worker its own libsql file.

Before pushing `main`, run `pnpm test:visual` (or `pnpm release:check`) on Linux. Open `playwright-report-visual/index.html` when it fails. If every diff is an intended UI change, run `pnpm test:visual:update`, commit the new WebP files, and push. If any diff is not intended, do not update the baselines and do not push.

When you fix a bug, add a regression test under `e2e/` or next to the unit tests in `src/lib/`. When you change a feature, add an E2E test for the most important user action before widening coverage. 回答直後の作成導線はスクロールなしで見える位置を守る（成長施策・E2E で担保）。
