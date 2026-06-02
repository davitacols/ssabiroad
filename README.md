# Pic2Nav

**Find where a photo was taken — and trust the answer.**

Pic2Nav is a hybrid photo-geolocation system. Give it an image and it returns a
location *with its evidence*: which signals fired (GPS, storefront text, visual
retrieval, scene reasoning), how confident it is on a calibrated scale, and —
crucially — it **abstains instead of guessing** when the evidence can't support a
claim. The product thesis is one line: **evidence, not guesses.**

This repo is the Next.js web app, the recognition API, and the NaviSense ML
retrieval service. The research behind the abstention/calibration model lives in
[`paper/`](paper/pic2nav-abstention-calibration-paper.md).

---

## How it works

An image is routed through an **evidence hierarchy** — cheap, deterministic signals
first; expensive reasoning only when needed — then a validation layer decides whether
to answer or abstain.

```
Input image
  ├─ EXIF / GPS          direct metadata, when present and valid
  ├─ OCR / visible text  storefront signs, street names, addresses  (Google Vision)
  ├─ Retrieval           match against learned place memory          (NaviSense ML)
  ├─ Scene reasoning     landmarks, regional cues                    (Claude)
  └─ Validation layer ─▶ Answer (location + calibrated confidence + evidence trail)
                      └▶ Abstain (no location + reason tag)
```

Every result carries a **graded state** — `exact answer`, `bounded guess`,
`evidence summary`, `ask for more`, or `hard abstain` — surfaced in the UI by the
**Evidence Panel**. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quickstart

```bash
npm install
cp .env.example .env.local      # then fill in the values — see docs/SETUP.md
npx prisma generate
npm run dev                     # http://localhost:3000
```

Recognition also needs the NaviSense ML service running and a few API keys
(Anthropic, Google Vision/Places). The full walkthrough — including the
credentials gotchas — is in **[docs/SETUP.md](docs/SETUP.md)**.

## Project structure

```
app/            Next.js App Router — pages + API routes
  api/location-recognition-v2/   the live recognition pipeline
  camera/        the scanner UI            research/  publications/  api-access/
components/
  ui/            design system (evidence-panel, icons, primitives)
  pic2nav/       product components (camera-minimal-v3 is the live scanner)
lib/             shared logic (auth, db, api-usage/quota, uploads)
prisma/          schema + migrations
navisense-ml/    Python ML retrieval service (CLIP + Pinecone + geocells)
paper/           the abstention & calibration research paper
docs/            architecture, setup, contributing  (docs/notes/ = archived history)
deploy/          deployment & ML-ops scripts
scripts/         operational scripts  (scripts/legacy/ = one-off dev scripts)
public/          static assets  (buildings/ test photos, test-noexif/ labeled set)
```

## Tech stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · Prisma + PostgreSQL
(Neon) · Anthropic Claude · Google Cloud Vision & Places · NaviSense ML (Python,
CLIP, Pinecone) · JWT auth.

## Documentation

| Doc | What's in it |
| --- | --- |
| [docs/SETUP.md](docs/SETUP.md) | Environment variables, database, ML service, common issues |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | The recognition pipeline, confidence model, design system, directory map, tech debt |
| [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) | Conventions, where things go, design rules |
| [paper/](paper/pic2nav-abstention-calibration-paper.md) | The research: calibration, coverage, abstention |

## Status

Working system with a deployed recognition pipeline and a small but growing
evaluation corpus. The research is an honest, preliminary calibration study — see
the in-app `/research` page and the paper. License: proprietary, all rights reserved.
