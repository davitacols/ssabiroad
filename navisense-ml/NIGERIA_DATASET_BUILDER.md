# Nigeria Dataset Builder

This builder replaces the older one-off collection scripts with a single dataset-first workflow.

It is designed to create a reviewable manifest before training NaviSense, instead of pushing raw
images directly into the ML service with inconsistent labels.

## What It Does

`build_nigeria_dataset.py` can combine:

- HOT OSM Nigeria GeoJSON building footprints
- OSM/Overpass building queries around seeded Nigerian cities
- optional Google reverse geocoding
- optional Google Street View image downloads

It writes one dataset run with:

- `manifests/dataset.jsonl`
- `manifests/summary.json`
- `images/` if Street View downloads are enabled

## Why This Exists

The legacy scripts under `scripts/data-collection/` are useful references, but they are not a safe
production data pipeline:

- they hard-code API keys or legacy ML endpoints
- they mix collection with immediate training side effects
- they do not produce one canonical manifest format
- they are difficult to audit or reproduce

This builder fixes that by making collection deterministic, reviewable, and source-aware.

## Required Inputs

Optional environment variables:

- `GOOGLE_MAPS_API_KEY`
- `DATASET_BUILD_ROOT`
- `HOTOSM_NIGERIA_GEOJSON`
- `OVERPASS_API_URL`
- `STREETVIEW_IMAGE_SIZE`
- `TRAINING_IMAGE_PREFIX`

If `GOOGLE_MAPS_API_KEY` is missing, the builder can still assemble a manifest from HOT OSM and
Overpass, but reverse geocoding and Street View downloads will be skipped.

## Common Runs

Manifest-only from HOT OSM:

```bash
python navisense-ml/build_nigeria_dataset.py \
  --hotosm-geojson data/hotosm_nga/buildings.geojson
```

HOT OSM plus city-seed Overpass enrichment:

```bash
python navisense-ml/build_nigeria_dataset.py \
  --hotosm-geojson data/hotosm_nga/buildings.geojson \
  --include-overpass \
  --overpass-per-city 120
```

Full manifest plus reverse geocode and Street View images:

```bash
python navisense-ml/build_nigeria_dataset.py \
  --hotosm-geojson data/hotosm_nga/buildings.geojson \
  --include-overpass \
  --reverse-geocode \
  --download-streetview
```

## Review Flow

Recommended next steps after building a run:

1. Inspect `summary.json` for source balance and image coverage.
2. Spot-check `dataset.jsonl` for wrong or weak labels.
3. Mark approved rows in `dataset.jsonl` with either:
   - `"approved": true`, or
   - `"review_status": "approved"`
4. Filter out low-signal records before sending anything to training.
5. Import the reviewed manifest into the canonical training corpus.

## Import Into Canonical Training

Dry-run the importer first:

```bash
python navisense-ml/import_reviewed_manifest.py \
  --manifest navisense-ml/data/datasets/nigeria-YYYYMMDD-HHMMSS/manifests/dataset.jsonl \
  --approved-only \
  --dry-run
```

For public-data promotion into the canonical training corpus, use the conservative gate:

```bash
python navisense-ml/import_reviewed_manifest.py \
  --manifest navisense-ml/data/datasets/nigeria-YYYYMMDD-HHMMSS/manifests/dataset.jsonl \
  --approved-only \
  --public-training-ready \
  --dry-run
```

`--public-training-ready` only keeps records that are:

- explicitly approved
- image-backed
- from allowed public sources such as `hotosm_nigeria` and `overpass_seed`
- specific enough to carry a real location label
- city-labeled
- part of a city-balanced batch large enough to avoid tiny destabilizing imports

Then import the approved rows into `NavisenseTraining`:

```bash
python navisense-ml/import_reviewed_manifest.py \
  --manifest navisense-ml/data/datasets/nigeria-YYYYMMDD-HHMMSS/manifests/dataset.jsonl \
  --approved-only \
  --public-training-ready \
  --source-tag nigeria-reviewed
```

Useful flags:

- `--limit 50` to test a small reviewed slice first
- `--skip-upload` for local-only validation runs
- `--default-confidence 0.9` if you want imported rows to carry a shared fallback confidence
- `--minimum-city-batch 4` to require more per-city balance before promotion
- `--minimum-total-batch 20` to block very small public-data imports
- `--public-source-allowlist hotosm_nigeria,overpass_seed` to make the public-source filter explicit

The importer uploads local images to the training image bucket by default and then upserts the
canonical rows into `NavisenseTraining`. It does not retrain the service automatically.

## Notes

- The builder defaults to a Nigeria-first city seed list.
- HOT OSM records are sampled spatially to avoid overconcentrating one neighborhood.
- Split hints are generated deterministically so the manifest can be used for downstream
  train/validation partitioning.
- This script intentionally does not auto-train the ML service. Collection and training should stay
  separate.
