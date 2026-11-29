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

E2E uses a real local libsql file, `data/e2e.db`, the Drizzle schema, and the migrations in `drizzle/`. Do not mock the database, do not use an in-memory client, and do not connect E2E to production Turso. `pnpm test:e2e` resets that file, applies the migrations, and loads a fixture set before `next start`. `pnpm e2e:db:reset` does the reset alone. `E2E_FIXTURE=crowd` loads the large set. Specs must create data through the browser. Fixtures are only prerequisite rows. Pages use `?internal=1`. Event titles start with `[test]`.

When you fix a bug, add a regression test under `e2e/` or next to the unit tests in `src/lib/`. When you change a feature, add an E2E test for the most important user action before widening coverage. 回答直後の作成導線はスクロールなしで見える位置を守る（成長施策・E2E で担保）。
