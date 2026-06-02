# Technical Report Plan: Pic2Nav Abstention Calibration

Working title: **When to Say "I Don't Know": Calibration and Coverage Analysis of a Hybrid Photo Geolocation System**

Alternate title: **The Geography of Uncertainty: Abstention Mechanisms in Production Geolocation**

## Thesis

Pic2Nav should not be evaluated only by whether it can output a location. For a production geolocation system, trust depends on knowing when the system answers, when it abstains, and whether its confidence score corresponds to real-world correctness. This report will treat abstention as a first-class system behavior and measure the trade-off between coverage, precision, and missed opportunities.

## Core Questions

| Question | Measurement | Why it matters |
| --- | --- | --- |
| When does Pic2Nav abstain? | Trigger frequencies by route, module, and rejection reason | Characterizes the decision boundary |
| What is the coverage rate? | `answered / total_inputs` | Shows how often users receive a location |
| What is the accuracy when not abstaining? | `correct_answers / answered` | Separates answer quality from total throughput |
| Is confidence calibrated? | Binned confidence versus empirical accuracy; ECE/MCE | Tests whether "90% confidence" behaves like 90% accuracy |
| What signals drive abstention? | Module-level failure, disagreement, and validation rejection correlations | Identifies which evidence channels are actually useful |
| What is the cost of abstention? | False abstention rate and abstention utility | Reveals whether abstention filters errors or hides solvable cases |

## Report Shape

Target length: 9 to 12 pages before appendix.

Target first release: arXiv preprint plus project blog summary.

Primary contribution: a production-grounded abstention and calibration analysis for hybrid photo geolocation, using Pic2Nav/NaviSense as the test system.

## 1. Introduction

Goal: motivate abstention as a trust problem rather than a product fallback.

Must include:

- Brief Pic2Nav recap: EXIF/GPS extraction, OCR/address parsing, retrieval memory, VLM reasoning, and route-side validation.
- Why binary output is insufficient: an answer can be wrong, and a null result can be either honest uncertainty or missed signal.
- Contribution statement: systematic coverage, precision, calibration, and abstention-utility analysis for a deployed hybrid geolocation pipeline.
- One surprising lead result once measured, such as:
  - GPS is highly precise but too sparse to drive coverage.
  - Retrieval confidence may be high even when geographic error is large.
  - Strict gates improve trust but suppress locatable images.
  - VLM fallback increases coverage but damages calibration.

## 2. Methodology

### 2.1 System Architecture Recap

Use this as Figure 1.

```text
Input Image
|-- EXIF / GPS extraction        -> c_gps, gps_validity, gps_source
|-- OCR / visible text parsing   -> c_ocr, extracted_address, text_type
|-- Retrieval matching           -> c_ret, nearest_matches, score_margin
|-- VLM / scene reasoning        -> c_vlm, scene_label, entity_hints
|
`-- Fusion and validation layer
    |-- Answer: location, method, confidence, evidence path
    `-- Abstain: null result, explanation tag, rejected candidates
```

Known implementation anchors:

- Production route includes route-side confidence gates for NaviSense ML output.
- Current NaviSense ML acceptance path checks confidence validity and rejects low-confidence or invalid results.
- Architectural matching uses stricter confidence gates than general retrieval.
- Existing ML evaluation JSON files already report `confidenceGate`, `scoreGate`, `averageConfidence`, distance errors, and within-radius metrics.

### 2.2 Abstention Triggers

The report should name every path to abstention or pseudo-abstention. Use a controlled vocabulary so logs can be grouped.

| Trigger tag | Definition | Example evidence |
| --- | --- | --- |
| `no_gps` | No usable EXIF/client GPS signal | Missing GPS metadata or invalid coordinates |
| `ocr_no_parse` | OCR succeeded but no usable address/business/landmark string was extracted | Text exists but no geocodable candidate |
| `ocr_low_confidence` | OCR-derived candidate below acceptance threshold | Address candidate below parser/geocoder confidence gate |
| `retrieval_low_score` | Retrieval produced candidates but below score gate | NaviSense V3 score below threshold |
| `retrieval_low_margin` | Top candidate too close to runner-up | Weak score separation |
| `module_disagreement` | High-confidence modules point to incompatible places | GPS and OCR disagree beyond radius tolerance |
| `validation_rejected` | Candidate found but route-side validation rejected it | Confidence range, coordinate range, or schema validation failure |
| `fallback_unavailable` | No fallback evidence path was available | No GPS, no OCR, no device location, no usable VLM result |
| `answered_low_confidence_fallback` | System returned a location but labeled it weak | Device GPS fallback or generic low-confidence location |

Important distinction: the current product may sometimes return a weak fallback instead of true abstention. The report should analyze both:

- **Hard abstention:** no location returned.
- **Soft abstention:** location returned with low confidence, generic fallback, or explicit warning.

### 2.3 Dataset

Use two evaluation strata.

| Stratum | Purpose | Minimum size | Ground truth source |
| --- | --- | ---: | --- |
| Controlled held-out set | Clean calibration and threshold sweeps | 200 to 500 images | Manually verified or canonical training labels |
| Production log sample | Real-world coverage and abstention behavior | 1,000+ events | User feedback plus manual audit subset |

Existing evidence to include as preliminary context:

- April 2026 held-out comparisons use 38 canonical records, 14 unique places, and deterministic place-grouped splits.
- The 2026-04-04 run evaluated 11 validation samples and reported both direct geolocation and NaviSense V3 metrics.
- The 2026-04-01 live metrics snapshot included 399 recognitions, 71 feedback items, and 63 verified feedback items.

Ground truth quality labels:

| Label | Meaning | Use |
| --- | --- | --- |
| `gold` | Exact or near-exact manually verified coordinates/address | Calibration, threshold tuning |
| `silver` | User-confirmed or high-confidence source-derived label | Secondary evaluation |
| `bronze` | Weak, inferred, or noisy label | Descriptive analysis only |
| `unknown` | No reliable ground truth | Coverage and trigger analysis only |

Critical gating rule: do not report accuracy, calibration, false abstention rate, or abstention utility on rows without `gold` or strong `silver` ground truth.

### 2.4 Metrics

| Metric | Definition | Notes |
| --- | --- | --- |
| Coverage rate | `answered / total_inputs` | Report hard and soft coverage separately |
| Hard abstention rate | `hard_abstained / total_inputs` | True null result |
| Soft abstention rate | `soft_abstained / total_inputs` | Low-confidence or generic fallback |
| Precision@answer | `correct_answers / answered` | Correctness should be radius-aware |
| Accuracy@R | `% answers within R km` | Use R = 1, 10, 25, 50 km |
| False answer rate | `wrong_answers / answered` | Complements precision |
| Abstention utility | `wrong_if_answered / abstained_with_ground_truth` | Requires counterfactual candidate logging |
| False abstention rate | `locatable_abstentions / abstained_with_ground_truth` | Measures missed opportunities |
| Expected calibration error | Weighted mean absolute bin gap | Use 10 equal-width bins initially |
| Maximum calibration error | Largest bin-level confidence/accuracy gap | Useful for safety claims |
| Brier score | Mean squared confidence error | Handles probabilistic confidence directly |

Correctness should be reported at multiple radii because geolocation has graded error:

- exact/venue: <= 1 km
- neighborhood: <= 10 km
- city-scale: <= 25 km
- regional: <= 50 km

## 3. Results

### 3.1 Overall Statistics

Required table:

| Statistic | Value | Notes |
| --- | ---: | --- |
| Total inputs evaluated | TBD | Include date range |
| Inputs with ground truth | TBD | Split by label quality |
| Hard abstentions | TBD | Null location |
| Soft abstentions | TBD | Low-confidence fallback |
| Coverage rate | TBD | Answered / total |
| Precision@answer <= 1 km | TBD | Strict venue-level |
| Precision@answer <= 10 km | TBD | Neighborhood-level |
| Precision@answer <= 25 km | TBD | City-level |
| Mean confidence when answered | TBD | Compare to empirical accuracy |

Preliminary numbers that can be cited carefully:

- On 2026-04-04, baseline NaviSense V3 reported median error `1.83 km`, within-10km rate `81.8%`, and average confidence `0.666` on 11 validation samples.
- On the same split, StreetCLIP NaviSense V3 reported median error `1.19 km`, within-10km rate `81.8%`, and average confidence `0.716`.
- The sample is too small for final claims, but it demonstrates that confidence and accuracy can be analyzed with the current evaluation outputs.

### 3.2 Calibration Analysis

Figure 2: confidence versus empirical accuracy.

Implementation:

1. Keep answered rows with ground truth.
2. Bucket by final confidence: `[0.0, 0.1), ... [0.9, 1.0]`.
3. For each bin, compute:
   - row count
   - mean confidence
   - accuracy within 1 km, 10 km, and 25 km
   - bin gap: `mean_confidence - empirical_accuracy`
4. Plot diagonal perfect-calibration line.

Interpretation language:

- Points below diagonal: overconfident.
- Points above diagonal: underconfident.
- Empty or tiny bins should be visually marked and excluded from strong claims.

### 3.3 Coverage Versus Precision

Figure 3: threshold sweep.

For threshold `t` from `0.0` to `1.0`:

- answer if `confidence >= t`
- abstain if `confidence < t`
- compute coverage
- compute precision among answered rows
- compute false abstention rate among abstained rows with ground truth

Report the trust operating point:

| Operating point | Threshold | Coverage | Precision@10km | False abstention rate |
| --- | ---: | ---: | ---: | ---: |
| Maximum coverage | TBD | TBD | TBD | TBD |
| Current production | TBD | TBD | TBD | TBD |
| 90% precision target | TBD | TBD | TBD | TBD |
| 95% precision target | TBD | TBD | TBD | TBD |

### 3.4 Module-Level Breakdown

Required table:

| Module | Answer contribution | Abstention contribution | Precision when primary | False abstention association |
| --- | ---: | ---: | ---: | ---: |
| GPS / EXIF | TBD | TBD | TBD | TBD |
| OCR / visible text | TBD | TBD | TBD | TBD |
| Retrieval / NaviSense V3 | TBD | TBD | TBD | TBD |
| VLM / scene reasoning | TBD | TBD | TBD | TBD |
| Validation layer | TBD | TBD | TBD | TBD |

Definitions:

- **Answer contribution:** percentage of non-abstained answers where the module was the primary accepted evidence path.
- **Abstention contribution:** percentage of abstentions where the module failed, contradicted another module, or was rejected.
- **Precision when primary:** answer correctness when that module is the selected route.
- **False abstention association:** abstained-but-locatable rows where this module's failure was a recorded cause.

### 3.5 Error Analysis

Break wrong answers and false abstentions into a compact taxonomy.

Wrong-answer classes:

- coordinate-level error: right entity, wrong coordinates
- franchise ambiguity: right brand, wrong branch
- landmark ambiguity: visually similar landmark or venue
- OCR hallucination/misread: wrong parsed address or business name
- retrieval neighbor error: nearest training example is visually similar but geographically wrong
- VLM prior error: plausible region/country, wrong actual place
- fallback leakage: device/current location used when image location differed

False-abstention classes:

- readable sign/address ignored
- GPS present but rejected
- retrieval candidate below conservative threshold
- multi-module disagreement where one module was actually correct
- locatable scene with insufficient training memory
- image quality low but still human-locatable

### 3.6 Geographic and Temporal Trends

Figure 4: geographic heatmap of abstention rate.

Group by:

- country
- region/city when available
- climate band or coarse cell if exact geography is unavailable

Report:

- coverage by geography
- precision by geography
- abstention rate by geography
- top false-abstention regions

Figure 5: temporal calibration drift.

Group by week or month:

- coverage
- precision@answer
- average confidence
- ECE
- module mix

This matters because training data imports and model/backbone changes can shift calibration even when overall demos look better.

## 4. Discussion

### 4.1 The Abstention Trade-off

Frame the central product question:

> A geolocation assistant can be maximally helpful, maximally cautious, or maximally trusted, but it cannot optimize all three independently.

Discuss:

- Low thresholds increase coverage but can leak false locations.
- High thresholds improve precision but may hide useful weak signals.
- The right operating point depends on product context:
  - casual discovery can tolerate weaker guesses
  - safety, legal, or logistics workflows need stronger abstention
  - research mode can expose uncertainty bands instead of a single answer

### 4.2 Limitations

Must be explicit:

- Ground truth may be noisy, especially for user feedback and non-exact labels.
- Production uploads are not representative of the world; they reflect user behavior.
- Geographic coverage is likely biased toward available training data and user regions.
- Module confidences may not be calibrated on the same scale.
- Counterfactual "would have been wrong" abstention utility requires rejected candidate logging.
- Current small held-out results are useful for shaping the evaluation, not enough for publication-strength claims.

### 4.3 Implications for No-Clue Extensions

The current behavior should evolve from binary abstention into graded uncertainty.

Suggested output modes:

| Mode | Output | Use case |
| --- | --- | --- |
| `exact_answer` | location plus high calibrated confidence | Strong evidence |
| `bounded_guess` | region/city plus uncertainty radius | Weak but useful signal |
| `evidence_summary` | detected clues, no coordinate | User-facing transparency |
| `ask_for_more` | request GPS, clearer signage, or another angle | Recoverable uncertainty |
| `hard_abstain` | no location, explanation tag | Honest no-clue case |

Weak-signal ensemble design:

- Treat weak OCR, scene priors, climate cues, retrieval neighbors, and VLM hints as probabilistic evidence.
- Do not force them into a point estimate unless calibrated confidence crosses the operating threshold.
- Use confidence intervals or uncertainty radii when exact coordinates are not justified.

## 5. Conclusion

The report should end with three concrete claims:

1. Pic2Nav's trustworthiness depends on calibrated abstention, not just improved recognition.
2. Coverage, precision, and false abstentions expose different failure modes and must be reported together.
3. The next production improvement is not only a stronger model, but better confidence semantics and evidence logging.

Close with:

- current measured findings
- what remains unknown
- invitation for community validation on broader geographies and open benchmarks

## Required Figures

| Figure | Asset | Data required | Status |
| --- | --- | --- | --- |
| Fig 1 | Architecture diagram | System route documentation | Ready to draw |
| Fig 2 | Calibration plot | Answered rows with confidence and correctness | Needs labeled evaluation export |
| Fig 3 | Coverage/precision curve | Confidence threshold sweep | Needs labeled evaluation export |
| Fig 4 | Geographic abstention heatmap | Coarse location, abstention flag, ground truth where available | Needs production/sample export |
| Fig 5 | Module contribution stacked bar | Evidence path and trigger tags | Needs structured logging |
| Fig 6 | Example image grid | Correct answer, correct abstention, false abstention, false answer | Needs anonymized examples |

## Data Schema Needed

Each evaluated input should be flattened into one row.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `input_id` | string | yes | Stable anonymized id |
| `captured_at` | datetime | no | If available |
| `evaluated_at` | datetime | yes | Evaluation timestamp |
| `image_source` | enum | yes | production, heldout, benchmark, manual |
| `ground_truth_lat` | float | conditional | Required for accuracy |
| `ground_truth_lng` | float | conditional | Required for accuracy |
| `ground_truth_quality` | enum | yes | gold, silver, bronze, unknown |
| `answered` | boolean | yes | True if any location returned |
| `hard_abstained` | boolean | yes | True if null result |
| `soft_abstained` | boolean | yes | True if weak fallback/warning |
| `final_lat` | float | conditional | Returned coordinate |
| `final_lng` | float | conditional | Returned coordinate |
| `final_confidence` | float | yes | Normalized 0 to 1 |
| `final_method` | string | yes | Primary route/method |
| `error_km` | float | derived | Haversine distance to ground truth |
| `correct_1km` | boolean | derived | `error_km <= 1` |
| `correct_10km` | boolean | derived | `error_km <= 10` |
| `correct_25km` | boolean | derived | `error_km <= 25` |
| `correct_50km` | boolean | derived | `error_km <= 50` |
| `c_gps` | float | no | Module confidence |
| `c_ocr` | float | no | Module confidence |
| `c_ret` | float | no | Module confidence |
| `c_vlm` | float | no | Module confidence |
| `gps_available` | boolean | yes | Evidence availability |
| `ocr_available` | boolean | yes | Evidence availability |
| `retrieval_available` | boolean | yes | Evidence availability |
| `vlm_available` | boolean | yes | Evidence availability |
| `trigger_tags` | string[] | yes | Abstention or rejection causes |
| `rejected_candidates` | json | no | Needed for abstention utility |
| `geography_bucket` | string | no | Country/city/coarse cell |
| `scene_type` | string | no | storefront, landmark, indoor, road, landscape |
| `image_quality` | enum | no | clear, blurred, dark, occluded, low-res |

## Analysis Queries

Coverage:

```sql
SELECT
  COUNT(*) AS total_inputs,
  SUM(CASE WHEN answered THEN 1 ELSE 0 END) AS answered_inputs,
  AVG(CASE WHEN answered THEN 1.0 ELSE 0.0 END) AS coverage_rate
FROM evaluation_rows;
```

Precision at answer:

```sql
SELECT
  AVG(CASE WHEN correct_10km THEN 1.0 ELSE 0.0 END) AS precision_at_answer_10km
FROM evaluation_rows
WHERE answered = TRUE
  AND ground_truth_quality IN ('gold', 'silver');
```

Calibration bins:

```sql
SELECT
  FLOOR(final_confidence * 10) / 10.0 AS confidence_bin,
  COUNT(*) AS n,
  AVG(final_confidence) AS mean_confidence,
  AVG(CASE WHEN correct_10km THEN 1.0 ELSE 0.0 END) AS empirical_accuracy_10km,
  AVG(final_confidence) - AVG(CASE WHEN correct_10km THEN 1.0 ELSE 0.0 END) AS calibration_gap
FROM evaluation_rows
WHERE answered = TRUE
  AND ground_truth_quality IN ('gold', 'silver')
GROUP BY 1
ORDER BY 1;
```

Abstention trigger frequencies:

```sql
SELECT
  trigger_tag,
  COUNT(*) AS abstention_count
FROM evaluation_rows
CROSS JOIN UNNEST(trigger_tags) AS trigger_tag
WHERE hard_abstained = TRUE OR soft_abstained = TRUE
GROUP BY trigger_tag
ORDER BY abstention_count DESC;
```

## Logging Gaps To Close Before Writing

| Gap | Why it blocks the report | Fix |
| --- | --- | --- |
| No explicit hard/soft abstention flag | Coverage becomes ambiguous | Add normalized decision outcome field |
| Rejected candidates not persisted | Cannot estimate abstention utility | Log top rejected candidate per module |
| Module confidences on different scales | Calibration may be meaningless | Store raw and normalized confidence separately |
| Missing trigger tags | Cannot characterize decision boundary | Emit controlled abstention/rejection reasons |
| Sparse ground truth | Evaluation becomes descriptive only | Create reviewed labeled subset |
| Fallback answers mixed with confident answers | Inflates coverage and hides uncertainty | Mark fallback class explicitly |

## Recommended Work Plan

1. **Define decision taxonomy.** Freeze the hard abstention, soft abstention, answered, and fallback labels.
2. **Export evaluation rows.** Build one flat CSV/JSONL file from held-out examples and production logs.
3. **Label a representative subset.** Prioritize 200 to 500 rows with geography and method diversity.
4. **Run baseline analysis.** Produce coverage, precision, calibration, and trigger tables.
5. **Sweep thresholds.** Identify current, 90%, and 95% precision operating points.
6. **Audit examples.** Select anonymized examples for correct answer, correct abstention, false answer, and false abstention.
7. **Write preprint.** Use the report structure above, with limitations stated early and clearly.
8. **Publish arXiv and blog first.** Then adapt to EarthVision/WACV/CVPR workshop depending on deadline fit.

## Draft Abstract

Hybrid photo geolocation systems combine metadata extraction, optical character recognition, visual retrieval, and vision-language reasoning to infer where an image was captured. In production, however, the central reliability question is not only whether such systems can produce a location, but whether they know when not to answer. We present a calibration and coverage analysis of Pic2Nav, a deployed hybrid photo geolocation system with explicit confidence gates and abstention behavior. We measure coverage, precision conditional on answering, confidence calibration, module-level failure contributions, and the utility cost of abstention. Preliminary held-out evaluations show that strong median geolocation performance can coexist with small-sample uncertainty and confidence drift, motivating a broader evaluation protocol. We argue that abstention should be treated as a first-class geolocation output, and we propose a graded uncertainty framework that separates exact answers, bounded guesses, evidence summaries, recoverable uncertainty, and hard abstention.

## Strongest Next Question

Do we have enough labeled ground truth for a representative sample? If yes, this can become an evaluative technical report. If no, the first version should be framed as a descriptive production analysis plus a proposed calibration protocol.
