# Setup

## Prerequisites

- Node.js 20+ and npm
- A PostgreSQL database (Neon recommended)
- Python 3.10+ (only if you run the NaviSense ML service locally)
- API keys: Anthropic, Google Cloud (Vision + Places)

## Install & run

```bash
npm install
cp .env.example .env.local      # fill in values (see table below)
npx prisma generate
npm run dev                     # http://localhost:3000
```

## Environment variables

Copy [`.env.example`](../.env.example) to `.env.local` and fill it in. The ones that
matter most for recognition:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Pooled Postgres connection (runtime queries) |
| `DIRECT_URL` | Unpooled connection (Prisma migrations) |
| `ANTHROPIC_API_KEY` | Claude — scene reasoning + address validation |
| `GOOGLE_APPLICATION_CREDENTIALS_JSON` | Vision service account for OCR (see gotcha below) |
| `GOOGLE_PLACES_API_KEY` | Place/address lookups |
| `ANONYMOUS_RECOGNITION_DAILY_LIMIT` | Free scans/day per IP (default `5`) |
| `REQUIRE_API_KEY_FOR_RECOGNITION` | `true` forces API-key (paid) access |
| `JWT_SECRET` | Auth token signing |
| `GOOGLE_CLOUD_STORAGE_BUCKET` | Upload bucket for recognition images |

> **Never commit real secrets.** `.env.example` holds placeholders only; `.env*.local`
> and credential JSON files are gitignored. If a key has ever been committed, **rotate
> it** — removing the file does not un-expose git history.

### Gotcha: Google Vision credentials

Store the service-account JSON as a **single line**. The `private_key` field contains
`\n` escapes that are valid JSON — do **not** convert them to real newlines, or
`JSON.parse` throws `Bad control character in string literal`. The bulletproof option
is **base64** (no newline/quote pitfalls), which the loader now accepts:

```bash
node -e "console.log(Buffer.from(require('fs').readFileSync('service-account.json')).toString('base64'))"
```

Paste the output as `GOOGLE_APPLICATION_CREDENTIALS_JSON`. A healthy boot logs
`Vision client initialized with JSON credentials successfully`.

## Database (Prisma + Neon)

```bash
npx prisma generate                 # generate client
npm run prisma:local                # local Prisma helper (scripts/prisma-local.ps1)
npm run db:migrate:local            # deploy migrations against the local/dev DB
```

- Confirm `.env.local` points at a **dev** database before running migrations.
- Neon free-tier compute auto-suspends when idle; a first request after idle can fail
  with `P1001 Can't reach database server` until the branch wakes.
- If `prisma migrate` throws `P1012`, your CLI and client versions disagree — pin the
  CLI: `npm i -D prisma@6.11.1`.

## NaviSense ML service

The retrieval step calls a separate Python service in [`navisense-ml/`](../navisense-ml/).
If it isn't running, recognition still works (GPS/OCR/Claude) but **every scan waits
out the retrieval timeout** — that's the usual cause of multi-second latency.

```bash
cd navisense-ml
pip install -r requirements.txt
python app.py        # then point the route's NaviSense URL at it
```

## Common issues

| Symptom | Cause / fix |
| --- | --- |
| `Failed to parse JSON credentials: Bad control character` | Vision creds formatting — use base64 (above). |
| `Navisense timeout` + ~100s latency | NaviSense service down — start it or it stalls every scan. |
| `Can't reach database server … P1001` | Neon branch suspended — wake it; logging is non-fatal. |
| `429` / `upgradeRequired` on recognition | Free daily limit hit — see `/api-access`, or raise `ANONYMOUS_RECOGNITION_DAILY_LIMIT`. |
| `P2022 column does not exist` | Schema drift — run pending migrations. |

## Testing images

[`public/buildings/`](../public/buildings/) has real test photos; raw phone originals
there carry GPS, the rest don't. [`public/test-noexif/`](../public/test-noexif/) is a
labeled no-EXIF set (GPS stripped, true coords in `GROUND-TRUTH.md`) for testing the
OCR/retrieval/reasoning paths — and for confirming the system abstains rather than
guesses. To transfer your own phone photos *with* GPS intact, use AirDrop/USB/"download
original" — not chat apps or screenshots, which strip EXIF.
