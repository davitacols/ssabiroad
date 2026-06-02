# NaviSense Backbone Experiment Plan

This service now supports configurable vision-language backbones. The current production
baseline remains:

- `NAVISENSE_BACKBONE_MODEL=openai/clip-vit-base-patch32`
- `PINECONE_INDEX_NAME=navisense-locations`

The first recommended non-default trial is:

- `NAVISENSE_BACKBONE_MODEL=geolocal/StreetCLIP`
- `PINECONE_INDEX_NAME=navisense-locations-geolocal-streetclip`

Use a fresh Pinecone index for every backbone family. Do not mix vectors from different
backbones in the same index.

## Why StreetCLIP first

StreetCLIP is a better-aligned candidate for visual geolocation than the generic CLIP baseline.
It should be treated as an experiment, not an automatic production replacement.

## Safe rollout steps

1. Copy the baseline `.env` to a new experiment env file.
2. Set `NAVISENSE_BACKBONE_MODEL=geolocal/StreetCLIP`.
3. Set `PINECONE_INDEX_NAME=navisense-locations-geolocal-streetclip`.
4. Deploy the service with the new env file.
5. Seed the fresh index using `seed_pinecone.py`.
6. Use distinct artifact keys for the experiment service so it does not reload baseline
   checkpoints on cold start.
7. Warm or retrain both services before comparing them.
8. Re-run `/evaluate-heldout` and compare against the baseline service on the same split.
9. Review retrieval quality, diagnostic metrics, and route-level feedback before promoting.

## What already happens automatically

- The service infers the embedding dimension from the configured backbone when possible.
- The app refuses to boot against a Pinecone index with the wrong vector dimension.
- Geolocation and NaviSense V3 checkpoints are skipped if their saved embedding size does
  not match the active backbone.
- Old training examples with incompatible embedding lengths are ignored.

## Recommended evaluation path

- `/evaluate-models` remains useful for a fast smoke test.
- `/evaluate-heldout` is the preferred comparison endpoint because it builds a deterministic
  place-grouped validation split from canonical records and reduces exact-place leakage between
  train and validation.
- Save the comparison output to `paper/data/` or another tracked location so experiment
  results remain reproducible.

## Suggested comparison checklist

- Average and median geolocation error
- Within 1 km / 10 km / 50 km rates
- Coarse-cell accuracy
- Retrieval quality on known duplicates
- False-positive rate on visually similar but geographically wrong scenes
- End-to-end route feedback quality after deployment
