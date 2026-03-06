# Builder Index Backend

Backend service for indexing ERC-8021 builder codes on Base and exposing analytics via Vercel API routes.

## Features

- Detects ERC-8021 builder code suffixes from transaction calldata
- Persists indexed data to SQLite (`better-sqlite3`)
- Polling scanner with checkpoint state (`scanner_state.last_processed_block`)
- Backfill script for historical ranges
- Seed script for known builders
- Serverless API routes for builders, profile, leaderboard, live feed, stats, and health

## Project Structure

```text
builder-index/
├── package.json
├── src/
│   ├── scanner.js
│   ├── db.js
│   ├── enrichment.js
│   └── utils.js
├── api/
│   ├── builders.js
│   ├── builder/
│   │   └── [code].js
│   ├── leaderboard.js
│   ├── live.js
│   ├── stats.js
│   └── health.js
├── scripts/
│   ├── backfill.js
│   └── seed-known.js
├── data/
├── vercel.json
├── .env.example
└── .gitignore
```

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create env file:

```bash
cp .env.example .env
```

3. Seed known builders (optional):

```bash
npm run seed
```

## Environment

```env
BASE_RPC_URL=https://mainnet.base.org
DB_PATH=./data/builders.db
SCAN_INTERVAL_MS=2000
START_BLOCK=latest
BASESCAN_API_KEY=
```

## Run Scanner

```bash
npm start
```

Behavior:

- Uses `scanner_state.last_processed_block` when available
- Otherwise starts from `START_BLOCK` (or current tip if `latest`)
- Polls chain tip every `SCAN_INTERVAL_MS`
- Retries RPC failures with exponential backoff
- Handles shutdown (`SIGINT`, `SIGTERM`) gracefully

## Backfill

```bash
npm run backfill -- --from 15000000 --to 15000100
```

- Scans in batches of 10 blocks
- Logs progress per batch
- Uses the same parser/storage flow as live scanner

## API

All responses include CORS header `Access-Control-Allow-Origin: *`.

- `GET /api/builders`
  - Query: `page`, `pageSize`, `sort`, `order`, `search`, `category`
- `GET /api/builder/:code`
  - Query: `txLimit`, `daysLimit`
- `GET /api/leaderboard`
  - Query: `period` (`24h`, `7d`, `30d`, `all`), `limit`
- `GET /api/live`
  - Query: `limit` (default 50)
- `GET /api/stats`
- `GET /api/health`

## ERC-8021 Detection Logic

Scanner checks the tail of calldata for:

1. Repeating marker `0x8021` at least 3 times
2. Delimiter `0x0b00` before marker run
3. UTF-8 builder code bytes immediately before delimiter

Parsed codes are validated against:

```text
^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$
```

Malformed calldata is ignored safely.
