# あうとき (Autoki)

軽量・共有可能なタイムゾーンミーティング調整ツール。候補日時をリンクで共有し、参加者が自分のタイムゾーンで空き時間を選び、主催者が重なる時間帯をヒートマップで確認できます。

**Autoki** — a lightweight, shareable timezone meeting scheduler. Japanese UI first, English supported.

## Features (v1)

- Landing page (Japanese default, English toggle)
- Create events with title, organizer timezone, date range or specific days, and time window
- Share page `/e/[id]` — invitees enter a name and mark availability (no login)
- Results page `/e/[id]/results?key=...` — heatmap + best slot highlights for organizers
- First-party analytics with daily summary API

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

## Environment variables

Copy `.env.example` to `.env.local`:

| Variable | Required | Description |
|----------|----------|-------------|
| `TURSO_DATABASE_URL` | Production | libSQL database URL from [Turso](https://turso.tech) |
| `TURSO_AUTH_TOKEN` | Production | Turso auth token for remote database |
| `ANALYTICS_API_KEY` | Recommended | Secret to protect `/api/analytics/summary` in production |
| `NEXT_PUBLIC_SITE_URL` | Optional | Canonical origin for sitemap, robots, OG, and JSON-LD. Defaults to `https://autoki-alpha.vercel.app` |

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

First-party only: events live in the `analytics_events` table on Turso/libSQL. No third-party pixels. New columns (`visitor_id`, `path`, `referrer_host`) are added automatically by `ensureDb` on first request — no manual migration.

| Type | When |
|------|------|
| `page_view` | One row per real client navigation (landing, create, share, results) |
| `create_event` | Event created |
| `share_open` | Share page loaded |
| `availability_submit` | Invitee submits availability |
| `best_slot_view` | Organizer opens results |

`page_view` is deduped on the client (short remount window) and again on the server for the same anonymous visitor + path, so React re-renders / Strict Mode remounts do not inflate counts. Obvious crawler and unfurl user agents (Googlebot, Slackbot, …) are dropped at ingest.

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
    "total": 215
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
      "total": 65
    }
  ],
  "paths": [
    { "path": "/", "pageViews": 80, "uniqueVisitors": 30 },
    { "path": "/create", "pageViews": 25, "uniqueVisitors": 18 }
  ],
  "referrers": [
    { "host": "(direct)", "pageViews": 70, "uniqueVisitors": 25 },
    { "host": "t.co", "pageViews": 10, "uniqueVisitors": 8 }
  ]
}
```

`totals.uniqueVisitors` is distinct visitors across the whole range (not the sum of daily uniques). `paths` and `referrers` are the top 20 for the range.

If `ANALYTICS_API_KEY` is unset, the summary endpoint is open (fine for local dev only).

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
| `npm run test` | Analytics unit tests |
| `npm run db:push` | Push Drizzle schema (optional; app auto-inits) |

## License

MIT
