"""
Data-driven calibration for the retrieval paths (similarity / architectural_matching).

The Pinecone retrieval paths emit raw scores (cosine / architectural rerank) that are
NOT probabilities — that's the source of NaviSense's documented overconfidence. This
module fits a small per-method logistic model that maps retrieval features to the
empirical probability of being correct, mirroring the regressor's `calibrate_confidence`
(held-out, success-labelled) but for retrieval.

Features per prediction:
  - raw_score       : raw cosine / architectural score (0..1)
  - cluster_support : how many of the top-k agree geographically (1..MAX_SUPPORT)
  - margin          : top-1 minus top-2 score

Until a model is fitted for a method, `confidence()` falls back to the caller's
heuristic, so behaviour is UNCHANGED until you deliberately calibrate. Fit offline from
held-out outcomes, then the service loads `retrieval_calibration.json` at startup.

Fit offline:
    python retrieval_calibration.py records.jsonl [success_km]
where records.jsonl has one JSON object per line:
    {"method": "similarity", "raw_score": 0.74, "cluster_support": 1, "margin": 0.02, "error_km": 4200}
(produce it by running held-out images through /predict — the response already returns
`raw_similarity` / `raw_architectural_score` and `calibration.{cluster_support,margin}` —
and comparing the returned coordinate to ground truth for `error_km`.)
"""

import json
import math
import os

import numpy as np

DEFAULT_ARTIFACT = os.getenv(
    "RETRIEVAL_CALIBRATION_PATH",
    os.path.join(os.path.dirname(__file__), "retrieval_calibration.json"),
)
MAX_SUPPORT = 5


def features_vector(raw_score, cluster_support, margin):
    """[bias, raw_score, cluster_support_norm, margin_norm] — all in a comparable 0..1 range."""
    cs = min(max(int(cluster_support), 1), MAX_SUPPORT)
    cs_norm = (cs - 1) / (MAX_SUPPORT - 1)
    margin_norm = min(max(float(margin), 0.0), 0.5) * 2.0
    return np.array([1.0, float(raw_score), cs_norm, margin_norm], dtype=float)


class RetrievalCalibrator:
    """Per-method logistic calibration, fit from held-out data, with heuristic fallback."""

    def __init__(self, models=None):
        self.models = {k: np.array(v, dtype=float) for k, v in (models or {}).items()}

    def has_model(self, method: str) -> bool:
        return method in self.models

    def confidence(self, method, raw_score, cluster_support, margin, cap, heuristic):
        """Calibrated P(correct) for a retrieval prediction, capped. Uses the fitted model
        for `method` if present, otherwise the caller's `heuristic` value."""
        weights = self.models.get(method)
        if weights is not None:
            z = float(features_vector(raw_score, cluster_support, margin) @ weights)
            z = max(min(z, 30.0), -30.0)
            p = 1.0 / (1.0 + math.exp(-z))
            return round(min(p, cap), 4)
        return round(min(float(heuristic), cap), 4)

    def fit(self, method, samples, epochs=800, lr=0.3, l2=1e-3):
        """samples: list of ((raw_score, cluster_support, margin), success_bool).
        Returns the fitted weight vector, or None if the labels are single-class."""
        if not samples:
            return None
        X = np.array([features_vector(*feat) for feat, _ in samples])
        y = np.array([1.0 if ok else 0.0 for _, ok in samples], dtype=float)
        if len(set(y.tolist())) < 2:
            return None  # all success or all failure — nothing to learn
        w = np.zeros(X.shape[1])
        n = len(y)
        for _ in range(epochs):
            p = 1.0 / (1.0 + np.exp(-np.clip(X @ w, -30, 30)))
            grad = X.T @ (p - y) / n + l2 * w
            w -= lr * grad
        self.models[method] = w
        return w

    def save(self, path=DEFAULT_ARTIFACT):
        with open(path, "w") as f:
            json.dump({k: v.tolist() for k, v in self.models.items()}, f, indent=2)

    @classmethod
    def load(cls, path=DEFAULT_ARTIFACT):
        try:
            with open(path) as f:
                return cls(models=json.load(f))
        except (FileNotFoundError, ValueError, json.JSONDecodeError):
            return cls()  # no artifact -> heuristic fallback for every method


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        print("usage: python retrieval_calibration.py records.jsonl [success_km]")
        raise SystemExit(1)
    records_path = sys.argv[1]
    success_km = float(sys.argv[2]) if len(sys.argv) > 2 else 25.0

    by_method = {}
    with open(records_path) as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            r = json.loads(line)
            feat = (r["raw_score"], r["cluster_support"], r["margin"])
            ok = float(r["error_km"]) <= success_km
            by_method.setdefault(r["method"], []).append((feat, ok))

    calibrator = RetrievalCalibrator.load()
    for method, samples in by_method.items():
        weights = calibrator.fit(method, samples)
        status = "fitted" if weights is not None else "skipped (single-class labels)"
        n_ok = sum(1 for _, ok in samples if ok)
        print(f"{method}: {len(samples)} samples ({n_ok} correct within {success_km}km) -> {status}")
    calibrator.save()
    print("saved", DEFAULT_ARTIFACT)
