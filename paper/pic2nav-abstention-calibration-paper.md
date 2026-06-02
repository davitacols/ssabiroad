# When to Say "I Don't Know": Calibration and Coverage Analysis of a Hybrid Photo Geolocation System

**Working technical report**

**System:** Pic2Nav / NaviSense  
**Draft date:** 2026-05-21  
**Status:** First full paper draft; abstention-specific results require the structured evaluation export described in Section 5.

## Abstract

Hybrid photo geolocation systems combine direct metadata, optical character recognition, visual retrieval, and vision-language reasoning to infer where an image was captured. In production, however, the central reliability question is not only whether such systems can produce a location, but whether they know when not to answer. A wrong location can be worse than no location, while excessive abstention can hide useful evidence from users. This report studies abstention as a first-class behavior in Pic2Nav, a deployed hybrid photo geolocation system built around EXIF/GPS extraction, OCR/address parsing, retrieval memory, geospatial priors, and route-side validation. We define a measurement framework for coverage, precision conditional on answering, calibration error, module-level rejection causes, false abstentions, and abstention utility. Preliminary held-out evaluations on 38 canonical records across 14 unique places show that retrieval-driven geolocation can produce strong median performance while remaining sensitive to small-sample shifts, backbone choice, and data promotion policy. A production snapshot of 399 recognitions and 63 verified feedback items further suggests that different evidence routes have sharply different reliability profiles. We argue that abstention should evolve from a binary null response into a graded uncertainty interface that separates exact answers, bounded guesses, evidence summaries, recoverable uncertainty, and hard "no clue" cases.

## 1. Introduction

Photo geolocation is often presented as a recognition problem: given an image, return the place where it was captured. In a deployed system, the problem is more delicate. Many images contain precise metadata. Some contain visible addresses, storefront signs, phone numbers, or landmarks. Others contain weak scene cues, ambiguous architecture, visually similar businesses, low-resolution text, or no useful geographic signal at all. A production geolocation system must therefore make two decisions: what location to return, and whether it should return any location at all.

Pic2Nav is built around this second decision. The system combines deterministic evidence, learned retrieval, and broader visual reasoning. EXIF and client GPS signals are treated as direct evidence when valid. OCR and address parsing can resolve visible text. NaviSense retrieval compares the image against a growing memory of verified places. Vision-language and external provider paths contribute when direct evidence is partial or messy. A route-side validation layer then accepts, rejects, or downgrades candidate locations.

This architecture creates a trust problem that cannot be summarized by top-line accuracy alone. A system with high answer precision but very low coverage may be too cautious to be useful. A system with high coverage but poor calibration may appear helpful while leaking false locations. A system that abstains often may be behaving responsibly, or it may be missing photos that a human could locate. The difference matters for user trust, dataset growth, and future "no-clue" extensions.

This report makes three contributions.

First, it defines abstention metrics for hybrid photo geolocation: hard coverage, soft coverage, precision conditional on answering, calibration error, false abstention rate, and abstention utility. Second, it maps those metrics onto Pic2Nav's actual evidence routes: GPS, OCR, retrieval, VLM reasoning, and validation rejection. Third, it uses existing held-out and production snapshots to establish a preliminary empirical baseline, while identifying the logging and labeling work required for a publication-grade abstention study.

The key claim is simple: Pic2Nav should not only be measured by how often it finds a place. It should be measured by whether its uncertainty is honest.

## 2. System Overview

Pic2Nav is a hybrid photo geolocation system. It does not rely on a single end-to-end model. Instead, it routes an input image through several evidence channels, each with different coverage and reliability characteristics.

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

The current production route follows an evidence hierarchy. Direct GPS evidence is preferred when present and valid. Readable addresses or business clues can override weaker geospatial priors. Retrieval paths are used when the image resembles a known or learned place. Broader model reasoning can help identify landmarks, businesses, or regional hints, but it is routed through validation rather than accepted blindly.

This route design has two consequences for calibration. First, confidence scores do not all come from the same statistical source. GPS confidence, OCR confidence, retrieval similarity, and VLM confidence are not naturally comparable. Second, abstention can occur at multiple points. A module can fail to produce evidence, a candidate can score below threshold, two modules can disagree, or the final route can reject a candidate that looks structurally invalid.

The system therefore requires a decision-level analysis rather than a model-only analysis. The relevant unit is not only "image embedding predicts coordinates." The relevant unit is: given all available evidence and validation rules, did the system answer, abstain, or return a weak fallback?

## 3. Abstention Definitions

We distinguish three output states.

| State | Definition | User meaning |
| --- | --- | --- |
| Hard answer | A specific location is returned with normal confidence semantics | The system believes the location is actionable |
| Soft abstention | A location or coarse hint is returned with weak confidence, fallback status, or warning | The system has a guess, but not a fully trusted answer |
| Hard abstention | No location is returned | The system does not have enough evidence |

This distinction is important because production systems often avoid literal null outputs. Pic2Nav may return a fallback from device GPS, a generic low-confidence location, or an explanatory error. Treating all non-null responses as equal would inflate coverage and hide uncertainty from the analysis. Treating all weak responses as abstentions would ignore that some are useful. We therefore separate hard coverage from soft coverage.

We also define a controlled vocabulary for abstention and rejection causes.

| Trigger tag | Definition |
| --- | --- |
| `no_gps` | No usable EXIF/client GPS signal was available |
| `ocr_no_parse` | OCR did not produce a usable address, business, or landmark candidate |
| `ocr_low_confidence` | OCR produced a candidate below acceptance threshold |
| `retrieval_low_score` | Retrieval produced candidates below score gate |
| `retrieval_low_margin` | Top retrieval candidate was not sufficiently separated from alternatives |
| `module_disagreement` | Evidence routes pointed to incompatible places |
| `validation_rejected` | A candidate was rejected by route-side validation |
| `fallback_unavailable` | No direct, retrieval, VLM, or device fallback path was usable |
| `answered_low_confidence_fallback` | The system returned a weak fallback rather than a fully trusted result |

These tags turn abstention from a vague product outcome into an analyzable decision boundary.

## 4. Methodology

### 4.1 Evaluation Units

Each evaluated image should be flattened into a single decision row. The row should include the input identifier, evidence availability, module confidences, final method, final confidence, answer state, trigger tags, rejected candidates, and ground truth if available.

The minimum required fields are:

| Field group | Required fields |
| --- | --- |
| Identity | `input_id`, `image_source`, `evaluated_at` |
| Output | `answered`, `hard_abstained`, `soft_abstained`, `final_method`, `final_confidence` |
| Location | `final_lat`, `final_lng`, `ground_truth_lat`, `ground_truth_lng`, `ground_truth_quality` |
| Evidence | `gps_available`, `ocr_available`, `retrieval_available`, `vlm_available` |
| Confidence | `c_gps`, `c_ocr`, `c_ret`, `c_vlm` |
| Abstention | `trigger_tags`, `rejected_candidates` |
| Context | `geography_bucket`, `scene_type`, `image_quality` |

Rows without reliable ground truth can still support descriptive coverage and trigger analysis. They should not be used for accuracy, calibration, false abstention, or abstention utility claims.

### 4.2 Ground Truth

The evaluation should stratify ground truth quality:

| Label | Meaning | Use |
| --- | --- | --- |
| Gold | Manually verified exact or near-exact location | Primary calibration and threshold tuning |
| Silver | User-confirmed or high-confidence source-derived label | Secondary evaluation |
| Bronze | Weak, inferred, or noisy label | Descriptive analysis only |
| Unknown | No reliable location label | Coverage and trigger analysis only |

The critical question for this report is whether Pic2Nav has a representative labeled sample. If it does, the paper can make evaluative claims. If it does not, the paper should be framed as a production analysis and calibration protocol, with preliminary evidence from existing held-out sets.

### 4.3 Metrics

Coverage measures whether the system returns a location:

```text
coverage = answered / total_inputs
hard_abstention_rate = hard_abstained / total_inputs
soft_abstention_rate = soft_abstained / total_inputs
```

Precision conditional on answering measures whether returned locations are correct:

```text
precision_at_answer_R = answered_correct_within_R / answered_with_ground_truth
```

Because geolocation correctness is graded, we report multiple radii:

| Radius | Meaning |
| --- | --- |
| 1 km | Venue or immediate area |
| 10 km | Neighborhood or local area |
| 25 km | City-scale correctness |
| 50 km | Regional correctness |

Calibration compares confidence against empirical correctness. For each confidence bin, we compute the mean confidence and the observed answer accuracy. Expected calibration error is:

```text
ECE = sum_b (n_b / N) * abs(acc_b - conf_b)
```

where `n_b` is the number of samples in bin `b`, `N` is the total number of answered samples with ground truth, `acc_b` is empirical accuracy, and `conf_b` is mean confidence.

Abstention utility estimates whether abstention prevented errors:

```text
abstention_utility = abstained_rows_that_would_have_been_wrong / abstained_rows_with_ground_truth
```

This requires rejected candidate logging. Without it, we can count abstentions and false abstentions, but cannot fully estimate the counterfactual value of abstaining.

False abstention rate measures missed opportunities:

```text
false_abstention_rate = locatable_abstentions / abstained_rows_with_ground_truth
```

A false abstention is an image where the system abstained, but ground truth and human audit show that sufficient evidence existed to return a location.

## 5. Data Sources

This draft uses existing Pic2Nav/NaviSense evaluation artifacts as preliminary evidence. The abstention-specific evaluation table has not yet been exported, so the results below should be read as a foundation rather than the final study.

### 5.1 Production Snapshot

The production snapshot from 2026-04-01 contains:

| Quantity | Value |
| --- | ---: |
| Stored recognitions | 399 |
| Total feedback items | 71 |
| Verified feedback items | 63 |
| Verified feedback rate | 88.73% |
| NaviSense training records | 38 |
| Baseline vectors in deployed index | 99 |

Feedback-bearing method results show that route-level reliability differs strongly by method.

| Method | Feedback items | Correct | Incorrect | Positive rate | Mean confidence |
| --- | ---: | ---: | ---: | ---: | ---: |
| `claude-address-search` | 38 | 35 | 3 | 92.11% | 0.9000 |
| `navisense-ml` | 12 | 7 | 5 | 58.33% | 1.0012 |
| `piexifjs-gps` | 8 | 8 | 0 | 100.00% | 0.9800 |
| `claude-immediate-uk` | 4 | 4 | 0 | 100.00% | 0.8500 |
| `navisense-location-claude-name` | 3 | 3 | 0 | 100.00% | 0.9726 |

These values are not a balanced benchmark. They are user-feedback-bearing production observations. Still, they reveal an important calibration concern: high mean confidence does not necessarily imply high empirical correctness across methods. In particular, the `navisense-ml` feedback slice reports a mean recognition confidence slightly above 1.0 while only 58.33% of feedback-bearing cases were marked correct. That suggests either confidence normalization drift, method-level overconfidence, selection bias in feedback, or some combination of the three.

### 5.2 Held-Out Backbone Comparisons

The held-out comparison artifacts evaluate baseline CLIP and StreetCLIP services using deterministic, place-grouped splits over a small canonical corpus. The 2026-04-01 comparison used 38 records, 14 unique places, 26 training samples, and 12 validation samples. The 2026-04-04 comparison used the same number of records and unique places, with 27 training samples and 11 validation samples.

The 2026-04-01 held-out comparison reported:

| Service path | Avg error km | Median error km | Within 10 km | Within 50 km | Avg confidence |
| --- | ---: | ---: | ---: | ---: | ---: |
| Baseline direct geolocation | 1374.29 | 973.85 | 0.00% | 0.00% | not reported |
| Baseline NaviSense V3 | 36.14 | 14.41 | 25.00% | 66.67% | 0.6986 |
| StreetCLIP direct geolocation | 1190.10 | 1233.04 | 0.00% | 0.00% | not reported |
| StreetCLIP NaviSense V3 | 5.96 | 5.92 | 100.00% | 100.00% | 0.7225 |

The 2026-04-04 held-out comparison reported:

| Service path | Avg error km | Median error km | Within 1 km | Within 10 km | Within 50 km | Avg confidence |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline direct geolocation | 921.21 | 7.69 | 0.00% | 54.55% | 81.82% | 0.9053 |
| Baseline NaviSense V3 | 917.09 | 1.83 | 0.00% | 81.82% | 81.82% | 0.6657 |
| StreetCLIP direct geolocation | 927.52 | 17.30 | 0.00% | 0.00% | 81.82% | 0.8765 |
| StreetCLIP NaviSense V3 | 924.42 | 1.19 | 18.18% | 81.82% | 81.82% | 0.7161 |

These results are intentionally treated as preliminary. The small validation sizes make them sensitive to outliers and split details. The 2026-04-01 run favored StreetCLIP strongly on the retrieval-driven V3 path. The 2026-04-04 run showed similar within-10km rates between baseline and StreetCLIP V3, with StreetCLIP having a slightly better median but a similar outlier tail. This instability is exactly why abstention and calibration need to be measured over a larger, more representative sample.

### 5.3 Public Data Import Lesson

On 2026-04-04, a Nigeria-first public-data import successfully expanded the baseline vector database from 100 to 104 vectors. Four approved, image-backed records were imported from a reviewed manifest, with upgraded city-level labels such as Abuja, Nigeria and Lagos, Nigeria.

The import improved data plumbing but destabilized held-out metrics. Before the import, baseline NaviSense V3 had average error 734.49 km, median error 5.75 km, within-10km rate 57.14%, and within-50km rate 85.71% over 14 validation samples. After the import, average error rose to 1883.81 km, median error improved to 1.36 km, within-10km rate rose to 60.00%, and within-50km rate fell to 73.33% over 15 validation samples.

This mixed result is important. It shows that adding a tiny number of reviewed public examples can improve some local metrics while worsening outlier behavior. For abstention calibration, the lesson is that data promotion policy is part of the uncertainty system. A model memory update can change not only accuracy but also confidence, coverage, and the shape of failure.

## 6. Preliminary Findings

### 6.1 Direct Evidence Is Sparse but High Value

The production feedback snapshot shows that GPS-derived routes can be highly reliable when present. `piexifjs-gps` had 8 correct results out of 8 feedback-bearing cases. This does not prove global GPS accuracy, but it supports the route hierarchy: direct metadata should remain a preferred evidence source when valid.

The limitation is coverage. Many user images lack usable EXIF GPS, and some GPS metadata may represent device or upload context rather than capture context. A calibrated system should therefore distinguish `gps_available`, `gps_valid`, and `gps_trusted`.

### 6.2 Route-Level Confidence Is Not Yet a Unified Probability

The production feedback table shows method-level confidence mismatch. `navisense-ml` has lower feedback precision than several other methods despite very high mean confidence. The likely cause is that confidence values are produced by different subsystems and are not normalized onto a shared probability scale.

This argues for separate raw and normalized confidences:

| Confidence type | Meaning |
| --- | --- |
| Raw module score | Native score from GPS, OCR, retrieval, or VLM subsystem |
| Route confidence | Fusion-layer confidence after method-specific scaling |
| Calibrated confidence | Empirically corrected probability of being correct within a chosen radius |

The final user-facing confidence should be the calibrated value, not a direct pass-through of a module score.

### 6.3 Retrieval-Driven Geolocation Can Be Strong but Volatile

The held-out results show that NaviSense V3 can outperform direct geolocation heads in median error and within-radius accuracy. On 2026-04-01, StreetCLIP NaviSense V3 achieved 100% within 10 km on 12 validation samples. On 2026-04-04, both baseline and StreetCLIP V3 achieved 81.82% within 10 km on 11 validation samples, while average error remained near 900 km due to outliers.

This combination is common in geolocation: a system may often be locally correct while occasionally making continent-scale errors. Abstention should target exactly those high-error tails. A model that improves median error but leaves large outliers unchecked still needs calibrated rejection.

### 6.4 Small Data Changes Can Move Calibration

The Nigeria import result shows why confidence cannot be treated as static. Adding four reviewed vectors changed held-out performance enough to alter interpretation. The system needs calibration monitoring after training imports, backbone changes, routing changes, and threshold changes.

For production, this suggests a deployment gate:

1. Run held-out error metrics.
2. Run coverage and precision sweep.
3. Run calibration bins.
4. Compare module-level trigger rates.
5. Promote only if accuracy, coverage, and calibration remain acceptable.

## 7. Full Abstention Evaluation Design

The final study should be run on two strata.

| Stratum | Purpose | Suggested size |
| --- | --- | ---: |
| Controlled held-out set | Clean calibration, threshold sweep, and false abstention audit | 200 to 500 images |
| Production log sample | Real-world coverage, module mix, and trigger frequencies | 1,000+ events |

The controlled set should be balanced by geography, method, and scene type. The production sample should preserve natural user distribution but include a manually labeled audit subset.

### 7.1 Calibration Plot

The calibration plot should bin answered rows by final confidence and compare mean confidence with empirical accuracy. Separate plots should be produced for 1 km, 10 km, and 25 km correctness.

Expected interpretation:

- Points on the diagonal indicate calibrated confidence.
- Points below the diagonal indicate overconfidence.
- Points above the diagonal indicate underconfidence.
- Empty bins or bins with fewer than 20 rows should be marked as low support.

### 7.2 Coverage-Precision Curve

A threshold sweep should answer the practical product question: what confidence threshold gives the best trade-off between answering often and answering correctly?

For each threshold, report:

| Threshold | Coverage | Precision@1km | Precision@10km | False abstention rate |
| ---: | ---: | ---: | ---: | ---: |
| 0.00 | TBD | TBD | TBD | TBD |
| 0.50 | TBD | TBD | TBD | TBD |
| Current production | TBD | TBD | TBD | TBD |
| 0.90 | TBD | TBD | TBD | TBD |
| 0.95 | TBD | TBD | TBD | TBD |

This curve should become the main decision tool for choosing Pic2Nav's production abstention threshold.

### 7.3 Module Contribution Table

The final study should report which modules drive answers and which modules drive abstentions.

| Module | Answer contribution | Abstention contribution | Precision when primary | False abstention association |
| --- | ---: | ---: | ---: | ---: |
| GPS / EXIF | TBD | TBD | TBD | TBD |
| OCR / visible text | TBD | TBD | TBD | TBD |
| Retrieval / NaviSense V3 | TBD | TBD | TBD | TBD |
| VLM / scene reasoning | TBD | TBD | TBD | TBD |
| Validation layer | TBD | TBD | TBD | TBD |

This table is likely to be more actionable than a single overall accuracy number. It can show, for example, whether OCR failures are causing missed opportunities, whether retrieval is overconfident, or whether validation is correctly filtering low-quality candidates.

### 7.4 Error and Abstention Taxonomy

Wrong answers should be categorized as:

| Error class | Description |
| --- | --- |
| Coordinate error | Right entity or area, wrong coordinate |
| Franchise ambiguity | Right brand, wrong branch |
| Landmark ambiguity | Visually similar landmark or venue |
| OCR misread | Wrong parsed address or business name |
| Retrieval neighbor error | Visually similar training image, geographically wrong |
| VLM prior error | Plausible region or country, wrong actual place |
| Fallback leakage | Device/current location used when image location differed |

False abstentions should be categorized as:

| False abstention class | Description |
| --- | --- |
| Readable text ignored | A visible sign/address was human-readable |
| GPS rejected | Usable GPS existed but was not trusted |
| Threshold too strict | Correct candidate scored below production gate |
| Disagreement mishandled | One module was correct but rejected due to conflict |
| Missing memory | Scene was locatable but absent from retrieval corpus |
| Image quality recoverable | Image was difficult but still human-locatable |

These categories should be illustrated with anonymized examples.

## 8. Discussion

### 8.1 The Abstention Trade-Off

The central product trade-off is coverage versus trust. Lower thresholds increase the chance that users receive a location, but they also increase the risk of false answers. Higher thresholds protect precision, but they can suppress useful evidence and frustrate users whose photos are locatable.

The right operating point depends on use case. A casual exploration tool can expose weak guesses if uncertainty is clear. A safety, compliance, or logistics workflow should abstain more aggressively. A research interface can show the evidence path and confidence distribution instead of collapsing everything into a single coordinate.

For Pic2Nav, the best user experience is likely not one global threshold. A GPS-backed exact result, an OCR-backed address, a retrieval-backed storefront match, and a VLM-backed regional guess should not share identical confidence semantics. The system needs method-aware calibration.

### 8.2 From Binary Abstention to Graded Uncertainty

Current abstention is too blunt if it only returns location or no location. A more useful output space is:

| Mode | Output | Meaning |
| --- | --- | --- |
| `exact_answer` | Specific location with calibrated confidence | Strong evidence supports a point answer |
| `bounded_guess` | Region, city, or coordinate with uncertainty radius | Evidence is useful but not exact |
| `evidence_summary` | Detected clues without coordinate | The system can explain what it sees |
| `ask_for_more` | Request GPS, clearer sign, or second angle | The uncertainty is recoverable |
| `hard_abstain` | No location with reason tag | Honest no-clue case |

This graded interface would let Pic2Nav be helpful without overclaiming. It also gives users a path to improve results: upload a clearer image, enable GPS, crop signage, or provide feedback.

### 8.3 Implications for Weak-Signal Ensembles

Weak signals are valuable, but dangerous when forced into exact coordinates. Scene priors, language hints, climate cues, architectural style, phone number prefixes, and low-confidence retrieval neighbors should contribute to a probability distribution, not automatically to a point estimate.

The abstention framework provides a place for these signals. A weak-signal ensemble can raise confidence from hard abstention to bounded guess, or from bounded guess to exact answer, but only if calibration shows that the resulting confidence corresponds to actual correctness.

### 8.4 Limitations

This draft has several limitations.

First, the abstention-specific export has not yet been produced. Existing artifacts report confidence, error, route methods, and feedback outcomes, but do not fully log rejected candidates or normalized abstention trigger tags. Second, current held-out samples are small. The 38-record, 14-place corpus is useful for engineering discipline, but it is not enough for strong publication claims. Third, production feedback is selection-biased. Users are more likely to provide feedback on surprising, useful, or wrong results than on a uniformly random sample. Fourth, confidence scores are currently mixed across evidence routes, so raw confidence is not guaranteed to be comparable between modules. Finally, geographic coverage is likely uneven, and calibration may differ sharply by country, city, scene type, and data availability.

These limitations are not reasons to avoid publication. They are reasons to state the paper's contribution carefully: a production-grounded abstention framework, preliminary evidence, and a concrete path to larger evaluation.

## 9. Conclusion

Pic2Nav's reliability depends on more than recognition accuracy. The system must know when to answer, when to downgrade confidence, and when to say "I don't know." Existing production and held-out snapshots already show why this matters: method-level reliability differs sharply, retrieval-driven paths can perform well while retaining large outlier errors, and small data updates can change evaluation behavior.

This report reframes abstention as a measurable part of geolocation. Coverage, precision conditional on answering, calibration error, false abstention rate, and abstention utility should be reported together. The next step is to export a structured decision table with module confidences, rejected candidates, trigger tags, and reliable ground truth. Once that table exists, Pic2Nav can move from anecdotal confidence gates to calibrated uncertainty.

The broader lesson is that a trustworthy geolocation system should not always know the answer. It should know what kind of answer it has.

## Appendix A: Figures To Produce

| Figure | Title | Required data |
| --- | --- | --- |
| Fig. 1 | Hybrid Pic2Nav architecture | System route documentation |
| Fig. 2 | Confidence calibration plot | Answered rows with confidence and correctness |
| Fig. 3 | Coverage versus precision curve | Threshold sweep over labeled rows |
| Fig. 4 | Geographic abstention heatmap | Geography bucket and abstention flag |
| Fig. 5 | Module contribution stacked bar | Evidence path and trigger tags |
| Fig. 6 | Example decision grid | Anonymized correct answer, correct abstention, false answer, false abstention |

## Appendix B: Analysis Queries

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

## Appendix C: Immediate Engineering Tasks

| Task | Reason |
| --- | --- |
| Add `decision_outcome` to recognition logs | Separates hard answer, soft abstention, and hard abstention |
| Persist `trigger_tags` | Enables decision-boundary analysis |
| Persist rejected candidates | Enables abstention utility analysis |
| Store raw and normalized confidences | Prevents mixed confidence scales |
| Export labeled evaluation JSONL | Enables calibration and threshold sweeps |
| Label 200 to 500 representative rows | Upgrades the report from descriptive to evaluative |
| Add anonymized example gallery | Makes failure modes concrete and credible |

