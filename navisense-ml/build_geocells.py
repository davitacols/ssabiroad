"""build_geocells.py - adaptive H3 partition for the NaviSense geolocation head.

Subdivides cells until each holds <= max_points (PlaNet-style adaptive cells),
so classification capacity follows data density: fine cells in dense regions,
coarse cells over sparse areas. Emits geocells.json consumed by GeocellIndex /
GeolocationEstimator's geocell head.

Deps: h3>=4.0  (v3 API names: geo_to_h3 / h3_to_geo / h3_get_resolution)

Usage:
  python build_geocells.py                       # pull coords from Postgres (app.py env)
  python build_geocells.py --jsonl points.jsonl  # or {"latitude":..,"longitude":..} per line
  python build_geocells.py --upload-s3           # also push to ML_ARTIFACTS_BUCKET

Re-run after meaningfully growing the labeled set, then POST /retrain so the
geocell head re-fits to the new partition.
"""

import argparse
import json
import os
from collections import defaultdict

import h3  # v4 API

BASE_RES = 2
MAX_RES = 8
MAX_POINTS = 50
MIN_POINTS = 1


def load_points_from_db():
    import psycopg2

    conn = psycopg2.connect(
        host=os.getenv("POSTGRES_HOST"),
        database=os.getenv("POSTGRES_DATABASE"),
        user=os.getenv("POSTGRES_USER"),
        password=os.getenv("POSTGRES_PASSWORD"),
        sslmode="require",
    )
    cur = conn.cursor()
    cur.execute(
        'SELECT latitude, longitude FROM "NavisenseTraining" '
        "WHERE verified = true AND latitude IS NOT NULL AND longitude IS NOT NULL"
    )
    rows = list(cur.fetchall())
    cur.execute(
        'SELECT lf."correctLat", lf."correctLng" FROM location_feedback lf '
        'WHERE lf."wasCorrect" = true '
        'AND lf."correctLat" IS NOT NULL AND lf."correctLng" IS NOT NULL'
    )
    rows += list(cur.fetchall())
    cur.close()
    conn.close()
    return [(float(lat), float(lng)) for lat, lng in rows]


def load_points_from_jsonl(path):
    points = []
    with open(path) as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            record = json.loads(line)
            points.append((float(record["latitude"]), float(record["longitude"])))
    return points


def build_adaptive_cells(points, base_res, max_res, max_points):
    """Bucket at base_res, recursively subdivide hot cells into disjoint leaves."""
    buckets = defaultdict(list)
    for lat, lng in points:
        buckets[h3.latlng_to_cell(lat, lng, base_res)].append((lat, lng))

    leaves = {}
    stack = list(buckets.items())
    while stack:
        cell, cell_points = stack.pop()
        resolution = h3.get_resolution(cell)
        if len(cell_points) <= max_points or resolution >= max_res:
            leaves[cell] = cell_points
            continue
        children = defaultdict(list)
        for lat, lng in cell_points:
            children[h3.latlng_to_cell(lat, lng, resolution + 1)].append((lat, lng))
        stack.extend(children.items())
    return leaves


def maybe_upload_gcs(out_path, artifact):
    import gcs_storage

    if not gcs_storage.is_available():
        print("google-cloud-storage unavailable; skipping artifact upload")
        return
    try:
        bucket = gcs_storage.artifacts_bucket()
    except Exception:
        print("No GCS_BUCKET / ML_ARTIFACTS_BUCKET set; skipping GCS upload")
        return
    key = os.getenv("GEOCELLS_S3_KEY", "navisense-ml-artifacts/geocells.json")
    gcs_storage.upload_bytes(
        key,
        json.dumps(artifact).encode("utf-8"),
        content_type="application/json",
        bucket=bucket,
    )
    print(f"Uploaded geocells artifact to gs://{bucket}/{key}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--jsonl")
    parser.add_argument("--out", default="geocells.json")
    parser.add_argument("--base-res", type=int, default=BASE_RES)
    parser.add_argument("--max-res", type=int, default=MAX_RES)
    parser.add_argument("--max-points", type=int, default=MAX_POINTS)
    parser.add_argument("--min-points", type=int, default=MIN_POINTS)
    parser.add_argument("--upload-s3", action="store_true")
    args = parser.parse_args()

    points = load_points_from_jsonl(args.jsonl) if args.jsonl else load_points_from_db()
    if not points:
        raise SystemExit("No training coordinates found")

    leaves = build_adaptive_cells(points, args.base_res, args.max_res, args.max_points)
    leaves = {cell: pts for cell, pts in leaves.items() if len(pts) >= args.min_points}
    if not leaves:
        raise SystemExit("No cells met --min-points; lower the threshold or add data")

    cells = []
    for class_index, (cell, cell_points) in enumerate(sorted(leaves.items())):
        center_lat, center_lng = h3.cell_to_latlng(cell)
        cells.append(
            {
                "h3": cell,
                "resolution": h3.get_resolution(cell),
                "class_index": class_index,
                "center_lat": center_lat,
                "center_lng": center_lng,
                "count": len(cell_points),
            }
        )

    artifact = {
        "scheme": "h3-adaptive",
        "base_resolution": args.base_res,
        "max_resolution": args.max_res,
        "max_points_per_cell": args.max_points,
        "num_cells": len(cells),
        "cells": cells,
    }
    with open(args.out, "w") as handle:
        json.dump(artifact, handle, indent=2)

    counts = sorted(cell["count"] for cell in cells)
    median = counts[len(counts) // 2]
    print(
        f"{len(points)} points -> {len(cells)} cells "
        f"(points/cell min/median/max: {counts[0]}/{median}/{counts[-1]})  ->  {args.out}"
    )
    if median < 20:
        print(
            "WARNING: median points/cell < 20. The geocell head will be data-starved; "
            "collect more labels or raise --max-points before relying on it."
        )

    if args.upload_s3:
        maybe_upload_gcs(args.out, artifact)


if __name__ == "__main__":
    main()
