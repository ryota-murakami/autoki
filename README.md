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

Events are persisted in the `analytics_events` table:

| Type | When |
|------|------|
| `page_view` | Page load (landing, create, share, results) |
| `create_event` | Event created |
| `share_open` | Share page loaded |
| `availability_submit` | Invitee submits availability |
| `best_slot_view` | Organizer opens results |

### Ingest

```http
POST /api/analytics
Content-Type: application/json

{ "type": "page_view", "metadata": { "path": "/" } }
```

### Daily summary (for cron / automation)

```http
GET /api/analytics/summary?from=2026-09-01&to=2026-09-30
Authorization: Bearer YOUR_ANALYTICS_API_KEY
```

Or pass `?key=YOUR_ANALYTICS_API_KEY` instead of the header.

Response shape:

```json
{
  "generatedAt": "2026-09-09T12:00:00.000Z",
  "range": { "from": "2026-09-01", "to": "2026-09-30" },
  "totals": {
    "pageViews": 120,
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
      "eventsCreated": 3,
      "shareOpens": 12,
      "availabilitySubmissions": 8,
      "bestSlotViews": 2,
      "total": 65
    }
  ]
}
```

If `ANALYTICS_API_KEY` is unset, the summary endpoint is open (fine for local dev only).

## Deploy to Vercel

1. Push to GitHub and import the repo in Vercel.
2. Set environment variables (`TURSO_*`, `ANALYTICS_API_KEY`).
3. Deploy — no build-time database step required.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server on port 43123 |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run db:push` | Push Drizzle schema (optional; app auto-inits) |

## License

MIT
