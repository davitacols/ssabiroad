"""
Re-host approved manifest images into GCS, decoupling the fragile CDN fetch from the DB
import. Emits a manifest whose image_url already points at GCS (+ image_hash set), so the
importer becomes a fast DB-only pass.

This machine's firewall throttles sustained outbound HTTPS (~200 connections/window ->
WinError 10013 / 10054), so the work runs in bounded batches: each round uploads what it
can, and when a round is fully blocked it cools down and resumes. Idempotent (skips images
already in GCS), so it is safe to re-run or interrupt.

  python backfill_gcs_images.py \
      --manifest data/mapillary/dataset.jsonl \
      --out data/mapillary/dataset.gcs.jsonl \
      --workers 8 --batch 200 --cooldown 180
"""

from __future__ import annotations

import argparse
import hashlib
import json
import mimetypes
import os
import re
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests
from requests.adapters import HTTPAdapter

try:
    from urllib3.util.retry import Retry
except Exception:  # pragma: no cover
    Retry = None

from dotenv import load_dotenv

SCRIPT_DIR = Path(__file__).resolve().parent
load_dotenv(SCRIPT_DIR / ".env", override=True)

import gcs_storage

TRAINING_IMAGE_PREFIX = os.getenv("TRAINING_IMAGE_PREFIX", "navisense-training/direct")
_local = threading.local()


def _session() -> requests.Session:
    """Per-thread keep-alive session, fail-fast (the firewall block is not worth long retries)."""
    s = getattr(_local, "session", None)
    if s is None:
        s = requests.Session()
        if Retry is not None:
            retry = Retry(total=1, connect=1, read=1, backoff_factor=0.3,
                          status_forcelist=(429, 500, 502, 503, 504))
            adapter = HTTPAdapter(max_retries=retry, pool_connections=4, pool_maxsize=4)
            s.mount("https://", adapter)
            s.mount("http://", adapter)
        s.headers.update({"User-Agent": "navisense-backfill/1.0"})
        _local.session = s
    return s


def is_approved(r: dict) -> bool:
    return bool(r.get("approved")) or bool(r.get("verified"))


def sanitize_segment(value, default="mapillary") -> str:
    cleaned = re.sub(r"[^a-z0-9_-]+", "-", (value or default).lower()).strip("-")
    return cleaned or default


def _clean(rec: dict) -> dict:
    return {k: v for k, v in rec.items() if k != "_error"}


def process(rec: dict):
    url = rec.get("image_url") or rec.get("imageUrl")
    if not url:
        return ("skip_no_url", rec)
    if "storage.googleapis.com" in url:
        return ("already_gcs", _clean(rec))
    try:
        resp = _session().get(url, timeout=30)
        resp.raise_for_status()
        body = resp.content
        h = hashlib.sha1(body).hexdigest()
        seg = sanitize_segment(rec.get("source"))
        ctype = (resp.headers.get("Content-Type") or "").split(";")[0].strip() or "image/jpeg"
        ext = mimetypes.guess_extension(ctype) or ".jpg"
        if ext == ".jpe":
            ext = ".jpg"
        key = f"{TRAINING_IMAGE_PREFIX}/{seg}/{h[:2]}/{h}{ext}"
        blob = gcs_storage.get_client().bucket(gcs_storage.default_bucket()).blob(key)
        if not blob.exists():
            blob.upload_from_string(body, content_type=ctype)
        out = _clean(rec)
        out["image_url"] = gcs_storage.public_url(key)
        out["image_hash"] = h
        return ("ok", out)
    except Exception as e:
        out = _clean(rec)
        out["_error"] = str(e)[:160]
        return ("error", out)


def main() -> None:
    ap = argparse.ArgumentParser(description="Re-host approved manifest images into GCS (batched, self-healing).")
    ap.add_argument("--manifest", default=str(SCRIPT_DIR / "data" / "mapillary" / "dataset.jsonl"))
    ap.add_argument("--out", default=str(SCRIPT_DIR / "data" / "mapillary" / "dataset.gcs.jsonl"))
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--batch", type=int, default=200, help="Records attempted per round.")
    ap.add_argument("--cooldown", type=int, default=180, help="Seconds to wait when a round is fully blocked.")
    ap.add_argument("--max-rounds", type=int, default=60)
    ap.add_argument("--all", action="store_true", help="Process all records, not just approved.")
    args = ap.parse_args()

    records = [json.loads(l) for l in Path(args.manifest).read_text(encoding="utf-8").splitlines() if l.strip()]
    todo = records if args.all else [r for r in records if is_approved(r)]
    print(f"{len(records)} records, {len(todo)} to re-host into GCS", flush=True)

    out_path = Path(args.out)
    out_records = []
    done_ids = set()
    if out_path.exists():
        for line in out_path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            r = json.loads(line)
            if r.get("record_id") and str(r.get("image_url", "")).startswith("https://storage.googleapis.com"):
                done_ids.add(r["record_id"])
                out_records.append(r)
        if done_ids:
            print(f"resuming: {len(done_ids)} already done in {out_path.name}", flush=True)
    remaining = [r for r in todo if r.get("record_id") not in done_ids]
    totals: Counter = Counter()
    rnd = 0

    while remaining and rnd < args.max_rounds:
        rnd += 1
        batch = remaining[: args.batch]
        rest = remaining[args.batch:]
        ok_recs, errored = [], []
        rc: Counter = Counter()
        with ThreadPoolExecutor(max_workers=args.workers) as ex:
            for status, rec in ex.map(process, batch):
                rc[status] += 1
                if status in ("ok", "already_gcs"):
                    ok_recs.append(rec)
                elif status == "error":
                    errored.append(rec)
                # skip_no_url -> dropped
        totals.update(rc)
        out_records.extend(ok_recs)
        # write progress each round (atomic-ish: full rewrite)
        with out_path.open("w", encoding="utf-8") as f:
            for r in out_records:
                f.write(json.dumps(_clean(r)) + "\n")
        remaining = [_clean(r) for r in errored] + rest
        print(f"round {rnd}: {dict(rc)} | uploaded {len(out_records)} | remaining {len(remaining)}", flush=True)

        if remaining and len(ok_recs) == 0:
            print(f"  fully blocked; cooling down {args.cooldown}s before resuming...", flush=True)
            time.sleep(args.cooldown)

    print(f"\nDONE rounds={rnd} totals={dict(totals)}", flush=True)
    print(f"uploaded {len(out_records)} GCS-url records -> {out_path}", flush=True)
    if remaining:
        print(f"WARNING: {len(remaining)} still unresolved after {rnd} rounds", flush=True)


if __name__ == "__main__":
    main()
