# あうとき (Autoki)

みんなの空き時間を集めて、すぐ日程を決めるグループ日程調整ツール。同じタイムゾーンの打ち合わせが基本で、海外メンバーがいてもそれぞれの現地時間で回答できます。

**Autoki** — collect everyone's free times and pick a date fast. Same time zone is the normal case, and it works across time zones too. Japanese site at `/`, English at `/en`.

## Features (v1)

- Landing page in Japanese (`/`) and English (`/en`)
- Create events with a title and dates. The time zone defaults to the creator and stays collapsed unless someone is in another zone
- Share page `/e/[id]` — invitees enter a name and mark availability (no login)
- Demo `/demo` and `/en/demo` — the same answer screen on a sample event, kept in the browser (no event is created)
- Results page `/e/[id]/results?key=...` — heatmap + best slot highlights for organizers
- First-party analytics with daily summary API
- Time-difference pages for major city pairs (`/jisa`, `/en/time-difference`, …)

## Tech stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS
- Turso (libSQL) via Drizzle ORM — serverless-friendly on Vercel
- Local file database for development (no external services required)

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:43123](http://localhost:43123).

The app uses a local SQLite file at `./data/autoki.db` when `TURSO_DATABASE_URL` is not set. Tables are created automatically on first request.

End-to-end tests are `npm run test:e2e` (Playwright, Chromium only). They are not part of `npm run build`. The suite builds once, then runs 4 shards × 4 workers. Each worker resets its own libsql file `data/e2e-shard-N-wM.db`, applies the Drizzle migrations, loads fixtures, and starts the app on its own port, beginning at 43123. `npm run test:e2e:serial` is the single-server run on `data/e2e.db` and port 43123. `npm run e2e:db:reset` reloads a file without the browser. Stop `npm run dev` first; it uses port 43123. Bug fixes need a regression test in `e2e/` or the unit suite. Feature changes add an E2E test for the most important action first. See `docs/testing.md`.

Visual tests are `npm run test:visual`. Baselines are Linux + Chromium only (Playwright 1.65.1, Chrome for Testing 159.0.8154.6) under `e2e/visual/__screenshots__/linux/`. Desktop is 1440×900 and mobile is 390×844. The clock is frozen at `2026-11-15T00:00:00.000Z` and the database is the real fixture file `data/e2e-visual.db`. Before pushing `main`, run `npm run test:visual`. If the HTML report at `playwright-report-visual/index.html` shows only intended diffs, run `npm run test:visual:update` and commit the new images. If any diff is not intended, do not update the baselines and do not push.

## Environment variables

Copy `.env.example` to `.env.local`:

| Variable | Required | Description |
|----------|----------|-------------|
| `TURSO_DATABASE_URL` | Production | libSQL database URL from [Turso](https://turso.tech) |
| `TURSO_AUTH_TOKEN` | Production | Turso auth token for remote database |
| `ANALYTICS_API_KEY` | Production | Secret for `/api/analytics/summary`. Required when `NODE_ENV=production` (Vercel and `next start`). `next dev` stays open if unset |
| `NEXT_PUBLIC_SITE_URL` | Optional | Canonical origin for sitemap, robots, OG, and JSON-LD. Defaults to `https://autoki.app` |

### Turso setup (production / Vercel)

1. Install the [Turso CLI](https://docs.turso.tech/cli) and sign in.
2. Create a database:
   ```bash
   turso db create autoki
   turso db show autoki --url
   turso db tokens create autoki
   ```
3. Add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` to Vercel project environment variables.
4. Deploy — schema is auto-migrated on first API request.

## Analytics

First-party only: events live in the `analytics_events` table on Turso/libSQL. No third-party pixels. New columns are added automatically by `ensureDb` on first request — no manual migration. Nullable additions: `visitor_id`, `path`, `referrer_host`, `ua_class` (`bot` / `mobile` / `desktop`), `internal` (`1` when the browser opted into internal traffic), `utm_source`, `utm_medium`, `utm_campaign`.

| Type | When |
|------|------|
| `page_view` | One row per real client navigation (landing, create, share, results, demo) |
| `create_event` | Event created |
| `share_open` | Share page loaded |
| `share_click` | Organizer pressed copy, LINE, X, or the device share sheet for the answer link (`metadata.placement`, `metadata.channel`). The decided-time paste stays `confirm_share_copy`. |
| `availability_submit` | Invitee submits availability |
| `best_slot_view` | Organizer opens results |
| `demo_view` | Answer-screen demo opened (`/demo` or `/en/demo`) |
| `demo_complete` | Visitor submits the demo and sees results |
| `cta_click` | Click on “create your own poll” or the “Made with Autoki” footer (`metadata.placement`) |

`page_view` is deduped on the client (short remount window) and again on the server for the same anonymous visitor + path, so React re-renders / Strict Mode remounts do not inflate counts. Crawler and unfurl user agents (Googlebot, Slackbot, HeadlessChrome, Playwright, curl, …) are stored with `ua_class = bot` and left out of `pageViews` / `uniqueVisitors`. The summary still returns `totals.bots`.

A JS crawler that sends a normal browser UA is not labeled `bot`. The summary still drops it when the only events for that visitor are direct `page_view`s (no referrer, UTM, or `ref`) and at least 8 such visitors hit the same path within 60 seconds. Those rows are `totals.suspectedAutomated`. They are not part of `uniqueVisitors`, the path / referrer / device / language / country breakdowns, `total`, or `bots`. A shared event link (`utm_source=copy` or any referrer) or a `page_engage` keeps the visitor, and so does a single direct visit.

A second read-side filter catches crawlers that are spread across the day. For each visitor and each calendar day in `tz`, the day is `suspectedCrawler` when every event is a direct `page_view` or `page_engage` (no referrer host, UTM, or `ref`) on one document, and the first and last of those events are at most 15 seconds apart. Repeating the same path, including a trailing slash or a query string, is still one document. The document is a deep SEO page or the create form (`/create`, `/en/create`, `/ko/create`). Deep pages are `/jisa/:slug` (including `/jisa/keisan`), `/en/time-difference/:slug`, `/en/meeting-planner`, `/tsukaikata/:slug`, `/en/use-cases/:slug`, `/hikaku`, `/hikaku/:slug`, `/en/alternatives`, and `/en/alternatives/:slug`. Home (`/`, `/en`, `/ko`), demo, diary, the `/jisa` and `/tsukaikata` indexes, and shared links (`/e/...`, `/en/e/...`, `/ko/e/...`) are not quiet documents — people open those directly, and chat apps drop the referrer — so this check leaves them in. A second path, a return later than 15 seconds, or any other event (create, answer, CTA, demo) keeps the day. Language and country are not part of this check. Those visitors are omitted from `uniqueVisitors`, `engagedVisitors`, `pageViews`, `paths`, and the other human breakdowns, in the totals and on that day.

A third check catches a dispersed fleet on the pages the quiet-path rule leaves in, including home and diary. On one calendar day, visitors who share a language and a device (`desktop` or `mobile`) and whose only event is one direct `page_view` (no referrer, UTM, `ref`, `page_engage`, click, input, answer, or create) are also `suspectedCrawler` when the group has at least 8 visitors, at least 3 paths, at least 4 countries, and no country is more than 70% of the group. Quiet-page bounces with that same shape count toward the group, so a few home or diary hits are removed with them. A smaller group stays, including a few real visitors of that language. Anyone who engaged stays and does not count toward the 8. The same omission and `?includeSuspected=1` apply. `totals.suspectedCrawler` is distinct visitors across the range; each daily row counts that day. The count is not part of `total`. `?includeSuspected=1` puts both suspected groups back into the headline numbers and still returns the counts. Rows are not deleted.

A fourth check drops a shape those two miss. `utm_source=planner` and `utm_medium=planner_cta` are the meeting planner's own create link, so that pair alone is not a crawler. A visitor is still `suspectedCrawler` for the day when the language is `zh`, the device is `desktop`, and the country is set and is not `JP`. The day has to be one document: a second `page_view` of that same path, including a trailing slash or a query string, is still one document. The first and last event, including `page_engage` on that document, have to fall within 15 seconds. The visible-time beacon fires at 4 seconds, so that beacon alone does not keep the day. A referrer or any other UTM does not keep the shape either. Japanese, Japan, mobile, a second path, a return later than 15 seconds, a shared `/e/...` link, and any click, input, answer, share, or create stay. The same omission and `?includeSuspected=1` apply.

### Internal traffic and campaigns

Open any page with `?internal=1` to set a long-lived `autoki_internal` cookie (about 400 days). Later events from that browser are stored with `internal = 1` and excluded from summary totals. `totals.internal` counts them. `?internal=0` clears the cookie.

`utm_source`, `utm_medium`, and `utm_campaign` on the landing URL are stored on the page view and kept for the rest of that browser tab. The summary `utm` array is the top campaigns among human, non-internal page views. Shared event links use `utm_medium=share` and `utm_source` of `line`, `x`, `copy`, or `webshare`. The post-answer prompt uses `utm_source=event&utm_medium=participant_cta`; the footer uses `utm_medium=footer`. Those queries are not part of the canonical URL, and event pages stay `noindex`.

Unique visitors are anonymous first-party ids (`autoki_vid` in `localStorage` + a first-party cookie). Random UUID, no PII, no fingerprinting. Rows created before this column exist still count toward `pageViews` but not `uniqueVisitors`.

### Ingest

```http
POST /api/analytics
Content-Type: application/json

{
  "type": "page_view",
  "visitorId": "550e8400-e29b-41d4-a716-446655440000",
  "metadata": { "path": "/", "referrer": "https://t.co/abc" }
}
```

The server stores `path` and the referrer **host** as columns (same-origin referrers become direct). Query strings (including organizer keys) are stripped from paths.

### Daily summary (for cron / automation)

Bearer and `?key=` auth are unchanged. Days default to UTC. Pass `tz=Asia/Tokyo` to bucket by JST and to interpret `from` / `to` as that zone’s midnights.

```http
GET /api/analytics/summary?from=2026-09-01&to=2026-09-30&tz=Asia/Tokyo
Authorization: Bearer YOUR_ANALYTICS_API_KEY
```

Or pass `?key=YOUR_ANALYTICS_API_KEY` instead of the header.

If `ANALYTICS_API_KEY` is unset, the summary endpoint is open only while `NODE_ENV` is not `production`. Production and Vercel preview return 401 until the key is set.

Response shape:

```json
{
  "generatedAt": "2026-09-09T12:00:00.000Z",
  "range": { "from": "2026-09-01", "to": "2026-09-30", "tz": "Asia/Tokyo" },
  "totals": {
    "pageViews": 120,
    "uniqueVisitors": 45,
    "eventsCreated": 8,
    "shareOpens": 45,
    "availabilitySubmissions": 32,
    "bestSlotViews": 10,
    "demoViews": 6,
    "demoCompletions": 2,
    "ctaClicks": 5,
    "total": 228,
    "bots": 4,
    "internal": 2,
    "suspectedAutomated": 0,
    "suspectedCrawler": 0
  },
  "daily": [
    {
      "date": "2026-09-09",
      "pageViews": 40,
      "uniqueVisitors": 15,
      "eventsCreated": 3,
      "shareOpens": 12,
      "availabilitySubmissions": 8,
      "bestSlotViews": 2,
      "demoViews": 1,
      "demoCompletions": 1,
      "ctaClicks": 1,
      "total": 68,
      "suspectedCrawler": 0
    }
  ],
  "paths": [
    { "path": "/", "pageViews": 80, "uniqueVisitors": 30 },
    { "path": "/create", "pageViews": 25, "uniqueVisitors": 18 }
  ],
  "referrers": [
    { "host": "(direct)", "pageViews": 70, "uniqueVisitors": 25 },
    { "host": "t.co", "pageViews": 10, "uniqueVisitors": 8 }
  ],
  "utm": [
    {
      "source": "newsletter",
      "medium": "email",
      "campaign": "oct",
      "pageViews": 6,
      "uniqueVisitors": 4
    }
  ]
}
```

`totals.uniqueVisitors` is distinct human, non-internal visitors across the whole range (not the sum of daily uniques). Suspected automated burst visitors and suspected crawler landings are omitted from that count. `paths`, `referrers`, and `utm` are the top 20 for the range. `totals.bots`, `totals.internal`, `totals.suspectedAutomated`, and `totals.suspectedCrawler` are extra counts and are not included in `total`.

## Time differences

`/jisa` lists city pairs. Each `/jisa/{slug}` page (for example `/jisa/tokyo-new-york`) is statically generated, DST-aware, and linked from the home page and the header. The call to action opens `/create?tz=Asia/Tokyo&with=America/New_York&title=...` so the organizer timezone and a suggested title are filled in.

## Canonical domain

`https://autoki.app` is the canonical host. `www.autoki.app`, `autoki-alpha.vercel.app`, and any other non-canonical production host 308 to the same path on `https://autoki.app`. `/api/*` is not redirected, so existing API callers keep working. Localhost and Vercel preview deployments (`VERCEL_ENV=preview` or a `-git-` hostname) are not redirected. The same host rules are in `next.config.ts`, `vercel.json`, and `src/proxy.ts`.

## IndexNow

Bing, Yandex, Naver, and Seznam share `https://api.indexnow.org/indexnow`. The verification key is the constant `INDEXNOW_KEY` in `src/lib/indexnow.ts`. The same 32 hex characters are the body of [`public/712c5dbe3b3410c0d7ebe29c138db828.txt`](public/712c5dbe3b3410c0d7ebe29c138db828.txt), served at `https://autoki.app/712c5dbe3b3410c0d7ebe29c138db828.txt`. The key is public by design. Do not add a second copy.

Run this only after the production deploy is live. Do not call it from the Vercel build. Preview deployments must not ping IndexNow.

```bash
npm run indexnow
```

That reads `https://autoki.app/sitemap.xml` and POSTs the public URL list. A `200` or `202` means the batch was accepted. `403` means the key file was missing. `422` means a URL did not match the host.

Pass URLs to submit only those pages (still filtered). After a diary post is live, future blog runs use:

```bash
npm run indexnow -- https://autoki.app/blog/YYYY-MM-DD-slug https://autoki.app/en/blog/YYYY-MM-DD-slug
```

`/e/*`, `/en/e/*`, `/api/*`, and any host other than `https://autoki.app` are never submitted. Each request carries at most 10,000 URLs.

## Deploy to Vercel

1. Push to GitHub and import the repo in Vercel.
2. Set environment variables (`TURSO_*`, `ANALYTICS_API_KEY`, optional `NEXT_PUBLIC_SITE_URL`).
3. Deploy — no build-time database step required.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server on port 43123 |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Unit tests (`node:test`) |
| `npm run test:e2e` | Playwright in Chromium, 4 shards × 4 libsql files. Not part of `npm run build` |
| `npm run test:e2e:serial` | The same suite on one server and `data/e2e.db` |
| `npm run test:visual` | Screenshot compare. Linux Chromium baselines. Does not update them |
| `npm run test:visual:update` | Replace baselines after every diff is an intended change |
| `npm run release:check` | Pre-push VRT gate. Same compare as `test:visual` |
| `npm run e2e:db:reset` | Delete the E2E file, apply Drizzle migrations, load fixtures |
| `npm run indexnow` | Submit the production sitemap to IndexNow |
| `npm run indexnow -- <url> …` | Submit those public URLs after a post is live |
| `npm run db:push` | Push Drizzle schema (optional; app auto-inits) |

## License

MIT
