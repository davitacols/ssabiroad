# NaviSense V3 Research Plan

## Goal

Build a larger, more multimodal NaviSense model that moves closer to the product story in the podcast:

- visual geolocation from a single image
- zero-shot landmark and architecture reasoning
- continuous geospatial priors instead of pure image-image lookup
- image-native urban and environmental signal estimation
- a stronger feedback loop that turns verified field images into better geographic intelligence

## Why We Need V3

The current NaviSense stack is useful, but it is still mostly a hybrid retrieval pipeline:

- exact image hash match
- CLIP embedding similarity in Pinecone
- heuristic architectural reranking
- a small coordinate regressor for unknown buildings
- OCR and external providers for enrichment

That works, but it is still narrower than the model behavior described in the podcast.

## Research Direction

NaviSense V3 should combine three ideas:

### 1. Image-to-location alignment

Instead of only comparing a query image to other images, train a model that aligns:

- image embeddings
- latitude/longitude embeddings

Repo implementation in this phase:

- CLIP image embeddings stay as the visual backbone
- a new Fourier location encoder maps lat/lng into the same embedding space
- a symmetric contrastive loss trains image and GPS embeddings together
- learned geospatial prior heads now predict coarse cells, climate bands, hemispheres, and a rough coordinate prior
- the model can retrieve likely coordinates even when there is no near-duplicate image

### 2. Zero-shot scene understanding

The podcast leans on the idea that the model understands architectural syntax and environmental cues. We can approximate that today with CLIP-style prompt matching.

Repo implementation in this phase:

- zero-shot landmark hypotheses
- zero-shot architectural style hypotheses
- zero-shot environment hypotheses
- image-native urban signals such as walkability, density, greenery, and terrain complexity

### 3. Multi-task geographic intelligence

Longer term, V3 should become a multi-head model:

- global region classification
- coordinate regression
- image-to-GPS contrastive alignment
- landmark recognition
- urban signal prediction
- OCR-aware text fusion

This repo change starts that path by adding the alignment head and zero-shot scene head without breaking the existing production pipeline.

## Immediate Build In This Repo

This phase adds:

1. `navisense_v3.py`
   - Geo alignment model using CLIP image features plus a Fourier location encoder
   - Artifact persistence for trained weights and cached training examples
   - Zero-shot prompt bank for landmark, architecture, environment, and urban signals

2. ML API integration
   - new scene understanding in prediction responses
   - geospatial alignment as a new inference path
   - model diagnostics and evaluation support

3. Research-safe rollout
   - existing exact-match, similarity, architectural match, and regression paths remain available
   - V3 is additive, so we can train and validate it incrementally
   - optional OCR and label clues can now be fused into the V3 query embedding when upstream text context exists

## Data We Still Need

To get closer to the podcast description, the next bottleneck is data quality and task coverage:

- more image-backed verified locations across many countries
- multiple viewpoints per place
- landmark labels and aliases
- architecture tags
- street-level urban signal labels
- OCR-rich storefront photos

## Recommended Next Training Phases

### Phase A

- train V3 alignment on the existing verified corpus
- calibrate confidence against held-out examples
- measure average km error and top-k cell recall

### Phase B

- add hierarchical region cells
- predict coarse region first, then fine coordinate residuals
- use region priors to stabilize unknown-location predictions
- current repo status: first-pass coarse-cell and climate/hemisphere priors are now implemented and fused into ranking

### Phase C

- train an urban signal head from weak labels
- bootstrap walkability and density labels from map data and street context
- replace current heuristic area scoring with image-grounded predictions

### Phase D

- add text fusion
- combine OCR tokens and CLIP image embeddings for landmark and business disambiguation
- support better zero-shot recognition of unfamiliar but text-rich places

## Key References

- CLIP paper: https://arxiv.org/abs/2103.00020
- StreetCLIP model card and cited preprint: https://huggingface.co/geolocal/StreetCLIP/blob/refs%2Fpr%2F2/README.md
- Open-domain image geolocalization preprint landing page: https://bytez.com/docs/arxiv/2302.00275/model
- Place Pulse urban perception background: https://pmc.ncbi.nlm.nih.gov/articles/PMC9950426/

## What "Closer To The Podcast" Means In Practice

After this phase, NaviSense is still not the final model described in the podcast. But it becomes meaningfully closer by adding:

- a true image-to-location representation layer
- zero-shot landmark and architecture reasoning
- image-native urban signal estimates
- a cleaner bridge from field data to a larger geospatial foundation model
