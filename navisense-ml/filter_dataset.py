"""
Automatic review/filter for a Mapillary dataset manifest (silver-tier).

Mapillary GPS is reliable, so we don't hand-verify coordinates. The "review" is just:
  1. spatial dedup  -> one image per ~cell_m grid cell (diversity, no near-duplicates)
  2. quality filter -> drop blurry (low Laplacian variance) and too-dark/too-bright frames
Survivors are auto-approved as silver. Spot-check a sample in the gallery; reserve human
review for a small gold held-out set used for calibration.

  python filter_dataset.py                                  # dedup + quality + auto-approve
  python filter_dataset.py --cell-m 30 --min-blur 70 --workers 24
  python filter_dataset.py --no-quality                     # dedup only (instant, no downloads)
"""

from __future__ import annotations

import argparse
import io
import json
import math
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import requests
from PIL import Image

SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_MANIFEST = SCRIPT_DIR / "data" / "mapillary" / "dataset.jsonl"


def load(manifest: Path):
    return [json.loads(l) for l in manifest.read_text(encoding="utf-8").splitlines() if l.strip()]


def cell_key(lat: float, lng: float, cell_m: float):
    dlat = cell_m / 111_320.0
    dlng = cell_m / (111_320.0 * max(math.cos(math.radians(lat)), 1e-6))
    return (round(lat / dlat), round(lng / dlng))


def spatial_dedup(records, cell_m: float):
    seen = {}
    for r in records:
        k = cell_key(r["latitude"], r["longitude"], cell_m)
        seen.setdefault(k, r)  # first per cell wins
    return list(seen.values())


def assess_quality(url: str, session: requests.Session):
    """Return (blur_variance, brightness_0_255, downloaded_ok)."""
    try:
        resp = session.get(url, timeout=30)
        resp.raise_for_status()
        img = Image.open(io.BytesIO(resp.content)).convert("L")
        # downscale large frames; blur/brightness are scale-robust and this is faster
        img.thumbnail((640, 640))
        arr = np.asarray(img, dtype=np.uint8)
        if arr.size == 0:
            return (0.0, 0.0, False)
        return (float(cv2.Laplacian(arr, cv2.CV_64F).var()), float(arr.mean()), True)
    except Exception:
        return (0.0, 0.0, False)


def main() -> None:
    p = argparse.ArgumentParser(description="Auto-filter + auto-approve a dataset manifest (silver-tier).")
    p.add_argument("--manifest", default=str(DEFAULT_MANIFEST))
    p.add_argument("--cell-m", type=float, default=35.0, help="Spatial dedup grid size in metres.")
    p.add_argument("--min-blur", type=float, default=50.0, help="Min Laplacian variance (lower = blurrier; dropped).")
    p.add_argument("--min-bright", type=float, default=22.0, help="Drop frames darker than this (0-255).")
    p.add_argument("--max-bright", type=float, default=240.0, help="Drop frames brighter than this (0-255).")
    p.add_argument("--workers", type=int, default=16, help="Parallel download workers.")
    p.add_argument("--no-quality", action="store_true", help="Dedup only — skip image download/quality.")
    args = p.parse_args()

    manifest = Path(args.manifest)
    records = load(manifest)
    print(f"loaded {len(records)} records")

    deduped = spatial_dedup(records, args.cell_m)
    print(f"after spatial dedup (~{args.cell_m:.0f}m): {len(deduped)} ({len(records) - len(deduped)} near-duplicates removed)")

    if args.no_quality:
        keep_ids = {r["record_id"] for r in deduped}
        reasons = Counter({"ok": len(deduped)})
        blurs = []
    else:
        session = requests.Session()

        def work(r):
            blur, bright, ok = assess_quality(r["image_url"], session)
            r["_blur"], r["_bright"] = blur, bright
            if not ok:
                r["_reason"] = "download_failed"
            elif blur < args.min_blur:
                r["_reason"] = "blurry"
            elif not (args.min_bright <= bright <= args.max_bright):
                r["_reason"] = "exposure"
            else:
                r["_reason"] = "ok"
            return r

        print(f"downloading + quality-checking {len(deduped)} images ({args.workers} workers)...")
        with ThreadPoolExecutor(max_workers=args.workers) as ex:
            list(ex.map(work, deduped))

        keep_ids = {r["record_id"] for r in deduped if r["_reason"] == "ok"}
        reasons = Counter(r["_reason"] for r in deduped)
        blurs = [r["_blur"] for r in deduped if r.get("_blur")]

    # Apply: survivors -> approved silver; everyone else -> gated.
    for r in records:
        keep = r["record_id"] in keep_ids
        r["approved"] = keep
        r["verified"] = keep
        if keep:
            r["label_quality"] = "silver"
        else:
            r.pop("label_quality", None)

    with manifest.open("w", encoding="utf-8") as f:
        for r in records:
            f.write(json.dumps({k: v for k, v in r.items() if not k.startswith("_") and v is not None}) + "\n")

    print(f"\nAPPROVED {len(keep_ids)} / {len(records)} (silver-tier)")
    print("dedup-survivor breakdown:", dict(reasons))
    if blurs:
        q = np.percentile(blurs, [10, 25, 50, 75, 90])
        print(f"blur variance percentiles [10/25/50/75/90]: {[round(float(x),1) for x in q]} (cutoff {args.min_blur})")
    per_city = Counter(r["city"] for r in records if r["record_id"] in keep_ids)
    print("approved per city:", dict(per_city))


if __name__ == "__main__":
    main()
