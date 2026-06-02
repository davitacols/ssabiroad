"""
Build a pan-African dataset manifest for NaviSense from Mapillary street-level imagery.

Mapillary is the best public source for geolocation training: crowd-sourced street-level
photos that carry real GPS, under CC-BY-SA, with broad African coverage and an open API.
This collector queries Mapillary by city bounding box, keeps the GPS coordinate + image
URL for each photo, and writes the same reviewable `dataset.jsonl` that
`import_reviewed_manifest.py` consumes — so nothing reaches training without review.

Every record is written with `approved: false`. Review, set `approved: true` on the good
rows, then run the importer (which gates on `--approved-only`).

Requires a (free) Mapillary access token:
  1. https://www.mapillary.com/dashboard/developers -> register an app -> copy the token.
  2. Put `MAPILLARY_ACCESS_TOKEN=MLY|...` in navisense-ml/.env.

Usage:
  python build_mapillary_dataset.py --per-city 150
  python build_mapillary_dataset.py --cities Lagos,Nairobi --per-city 300 --download
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import random
import time
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests

try:
    from dotenv import load_dotenv
except ModuleNotFoundError:
    def load_dotenv(dotenv_path: Optional[str] = None, override: bool = False, *args: Any, **kwargs: Any) -> None:
        path = Path(dotenv_path or ".env")
        if not path.exists():
            return None
        for raw_line in path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            if override or key.strip() not in os.environ:
                os.environ[key.strip()] = value.strip().strip('"').strip("'")
        return None


SCRIPT_DIR = Path(__file__).resolve().parent
load_dotenv(dotenv_path=str(SCRIPT_DIR / ".env"))

MAPILLARY_GRAPH = "https://graph.mapillary.com/images"
# Mapillary 500s ("reduce the amount of data") on large bboxes, so we sweep many small
# tiles instead. ~0.004 deg half-width (~445m) stays comfortably under the limit.
TILE_HALF_DEG = 0.004

# Pan-African city seeds (center + sampling radius in metres). Extend freely.
AFRICA_CITY_SEEDS: Tuple[Dict[str, Any], ...] = (
    {"name": "Lagos", "country": "Nigeria", "latitude": 6.4541, "longitude": 3.3947, "radius_m": 2500},
    {"name": "Abuja", "country": "Nigeria", "latitude": 9.0579, "longitude": 7.4951, "radius_m": 2500},
    {"name": "Accra", "country": "Ghana", "latitude": 5.6037, "longitude": -0.1870, "radius_m": 2500},
    {"name": "Nairobi", "country": "Kenya", "latitude": -1.2864, "longitude": 36.8172, "radius_m": 2500},
    {"name": "Kampala", "country": "Uganda", "latitude": 0.3476, "longitude": 32.5825, "radius_m": 2200},
    {"name": "Dar es Salaam", "country": "Tanzania", "latitude": -6.7924, "longitude": 39.2083, "radius_m": 2200},
    {"name": "Addis Ababa", "country": "Ethiopia", "latitude": 9.0300, "longitude": 38.7400, "radius_m": 2200},
    {"name": "Kigali", "country": "Rwanda", "latitude": -1.9441, "longitude": 30.0619, "radius_m": 2000},
    {"name": "Dakar", "country": "Senegal", "latitude": 14.7167, "longitude": -17.4677, "radius_m": 2200},
    {"name": "Johannesburg", "country": "South Africa", "latitude": -26.2041, "longitude": 28.0473, "radius_m": 2500},
    {"name": "Cape Town", "country": "South Africa", "latitude": -33.9249, "longitude": 18.4241, "radius_m": 2500},
    {"name": "Cairo", "country": "Egypt", "latitude": 30.0444, "longitude": 31.2357, "radius_m": 2500},
    {"name": "Casablanca", "country": "Morocco", "latitude": 33.5731, "longitude": -7.5898, "radius_m": 2500},
)


@dataclass
class DatasetRecord:
    record_id: str
    source: str
    latitude: float
    longitude: float
    city: str
    country: str
    image_url: str
    captured_at: Optional[str]
    license: str
    attribution: str
    approved: bool
    verified: bool
    confidence: float
    image_path: Optional[str] = None


def city_tiles(latitude: float, longitude: float, radius_m: float) -> List[Tuple[float, float]]:
    """Tile centres (lon, lat) covering the city radius. Mapillary rejects large bboxes,
    so we sweep a grid of small tiles instead of one big box."""
    lat_span = radius_m / 111_320.0
    lng_span = radius_m / (111_320.0 * max(math.cos(math.radians(latitude)), 1e-6))
    step = TILE_HALF_DEG * 2
    tiles: List[Tuple[float, float]] = []
    lat0 = latitude - lat_span
    while lat0 <= latitude + lat_span + 1e-9:
        lon0 = longitude - lng_span
        while lon0 <= longitude + lng_span + 1e-9:
            tiles.append((lon0, lat0))
            lon0 += step
        lat0 += step
    return tiles


def fetch_city_images(token: str, city: Dict[str, Any], per_city: int, session: requests.Session, per_tile: int = 5) -> List[Dict[str, Any]]:
    headers = {"Authorization": f"OAuth {token}"}
    collected: Dict[str, Dict[str, Any]] = {}
    tiles = city_tiles(city["latitude"], city["longitude"], city["radius_m"])
    random.shuffle(tiles)  # spread sampling across the whole city, not one dense corner
    for lon_c, lat_c in tiles:
        if len(collected) >= per_city:
            break
        bbox = f"{lon_c - TILE_HALF_DEG},{lat_c - TILE_HALF_DEG},{lon_c + TILE_HALF_DEG},{lat_c + TILE_HALF_DEG}"
        # Only a few images per tile -> distinct places across the city (diversity matters
        # far more for geolocation than many shots of the same block).
        params = {"fields": "id,computed_geometry,thumb_2048_url,captured_at", "bbox": bbox, "limit": str(max(per_tile, 1))}
        try:
            resp = session.get(MAPILLARY_GRAPH, params=params, headers=headers, timeout=60)
            if resp.status_code != 200:
                continue
            taken = 0
            for item in resp.json().get("data", []):
                key = str(item["id"])
                if key in collected:
                    continue
                collected[key] = item
                taken += 1
                if taken >= per_tile or len(collected) >= per_city:
                    break
        except requests.RequestException:
            continue
        time.sleep(0.1)
    return list(collected.values())


def to_record(city: Dict[str, Any], item: Dict[str, Any]) -> Optional[DatasetRecord]:
    geom = item.get("computed_geometry") or {}
    coords = geom.get("coordinates")
    thumb = item.get("thumb_2048_url")
    if not coords or len(coords) != 2 or not thumb:
        return None
    lon, lat = float(coords[0]), float(coords[1])
    captured = item.get("captured_at")
    captured_iso = (
        datetime.fromtimestamp(captured / 1000.0, tz=timezone.utc).isoformat()
        if isinstance(captured, (int, float))
        else None
    )
    return DatasetRecord(
        record_id=f"mapillary_{item['id']}",
        source="mapillary",
        latitude=round(lat, 7),
        longitude=round(lon, 7),
        city=city["name"],
        country=city["country"],
        image_url=thumb,
        captured_at=captured_iso,
        license="CC-BY-SA-4.0",
        attribution="Mapillary",
        approved=False,   # review gate — must be flipped to true before import
        verified=False,
        confidence=0.0,
    )


def download_image(url: str, dest: Path, session: requests.Session) -> bool:
    try:
        resp = session.get(url, timeout=60)
        resp.raise_for_status()
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(resp.content)
        return True
    except requests.RequestException:
        return False


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect a pan-African Mapillary dataset manifest for NaviSense.")
    parser.add_argument("--per-city", type=int, default=150, help="Max images per city (Mapillary cap 2000).")
    parser.add_argument("--cities", type=str, default="", help="Comma-separated subset of city names (default: all seeds).")
    parser.add_argument("--out", type=str, default=str(SCRIPT_DIR / "data" / "mapillary"), help="Output directory.")
    parser.add_argument("--per-tile", type=int, default=5, help="Max images sampled per tile (lower = wider spread).")
    parser.add_argument("--radius", type=int, default=0, help="Override city sampling radius in metres (0 = use seed).")
    parser.add_argument("--download", action="store_true", help="Also download images locally (emits image_path).")
    parser.add_argument("--dry-run", action="store_true", help="Query + report counts, write nothing.")
    args = parser.parse_args()

    token = os.getenv("MAPILLARY_ACCESS_TOKEN")
    if not token:
        raise SystemExit("MAPILLARY_ACCESS_TOKEN not set. Get a free token at "
                         "https://www.mapillary.com/dashboard/developers and add it to navisense-ml/.env")

    wanted = {c.strip().lower() for c in args.cities.split(",") if c.strip()}
    seeds = [c for c in AFRICA_CITY_SEEDS if not wanted or c["name"].lower() in wanted]
    if not seeds:
        raise SystemExit(f"No matching cities for: {args.cities}")

    out_dir = Path(args.out)
    session = requests.Session()
    records: List[DatasetRecord] = []
    per_city_counts: Dict[str, int] = {}
    seen_ids: set = set()

    for city in seeds:
        if args.radius:
            city = {**city, "radius_m": args.radius}
        try:
            items = fetch_city_images(token, city, args.per_city, session, per_tile=args.per_tile)
        except requests.RequestException as exc:
            print(f"  {city['name']}: query failed -> {exc}")
            per_city_counts[city["name"]] = 0
            continue

        kept = 0
        for item in items:
            rec = to_record(city, item)
            if rec is None or rec.record_id in seen_ids:
                continue
            seen_ids.add(rec.record_id)
            if args.download and not args.dry_run:
                local = out_dir / "images" / city["name"].replace(" ", "_") / f"{item['id']}.jpg"
                if download_image(rec.image_url, local, session):
                    rec.image_path = str(local.relative_to(out_dir)) if local.exists() else None
            records.append(rec)
            kept += 1
        per_city_counts[city["name"]] = kept
        print(f"  {city['name']}, {city['country']}: {kept} geotagged images")
        time.sleep(0.3)  # be polite to the API

    print(f"\nTotal: {len(records)} records across {len(seeds)} cities")
    if args.dry_run:
        print("(dry-run — nothing written)")
        return

    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / "dataset.jsonl"
    with manifest_path.open("w", encoding="utf-8") as f:
        for rec in records:
            f.write(json.dumps({k: v for k, v in asdict(rec).items() if v is not None}) + "\n")

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": "mapillary",
        "total_records": len(records),
        "per_city": per_city_counts,
        "approved": False,
        "note": "Review and set approved=true before running import_reviewed_manifest.py --approved-only",
    }
    (out_dir / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"wrote {manifest_path}")
    print(f"wrote {out_dir / 'summary.json'}")
    print("\nNext: review rows, set approved=true on the good ones, then:")
    print(f"  python import_reviewed_manifest.py --manifest {manifest_path} --approved-only --dry-run")


if __name__ == "__main__":
    main()
