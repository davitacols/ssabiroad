"""
Review helper for a Mapillary (or any) dataset manifest.

Two modes:

1. Generate a self-contained review gallery (default):
     python build_review_gallery.py
   Opens-ready `review.html`: a filterable image grid (city dropdown, lazy-loaded
   thumbnails, coords). Click a card to approve/unapprove; "Approve all shown" for bulk.
   Hit "Download approved.json" to export the approved record_ids.

2. Apply approvals back to the manifest:
     python build_review_gallery.py --apply approved.json
   Sets approved=true on those record_ids in dataset.jsonl (everything else stays gated).

Workflow: generate -> review in browser -> download approved.json -> --apply ->
import_reviewed_manifest.py --approved-only.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Dict, List

SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_MANIFEST = SCRIPT_DIR / "data" / "mapillary" / "dataset.jsonl"


def load_records(manifest: Path) -> List[Dict]:
    return [json.loads(line) for line in manifest.read_text(encoding="utf-8").splitlines() if line.strip()]


def write_gallery(records: List[Dict], out_html: Path) -> None:
    # Embed a slim view of each record; the page handles filtering/approval client-side.
    slim = [
        {
            "id": r.get("record_id"),
            "url": r.get("image_url"),
            "city": r.get("city", ""),
            "country": r.get("country", ""),
            "lat": r.get("latitude"),
            "lng": r.get("longitude"),
            "approved": bool(r.get("approved")),
        }
        for r in records
        if r.get("image_url")
    ]
    payload = json.dumps(slim)
    html = """<!doctype html><html><head><meta charset="utf-8"><title>NaviSense dataset review</title>
<style>
 :root{--clay:#cc785c}
 body{margin:0;font-family:system-ui,sans-serif;background:#faf9f5;color:#1c1917}
 header{position:sticky;top:0;background:#faf9f5;border-bottom:1px solid #e7d4c9;padding:12px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;z-index:5}
 header b{font-size:15px}
 select,button{font:inherit;padding:6px 10px;border-radius:8px;border:1px solid #d6d3d1;background:#fff;cursor:pointer}
 button.primary{background:#1c1917;color:#faf9f5;border-color:#1c1917}
 .count{margin-left:auto;font-variant-numeric:tabular-nums;color:#57534e}
 .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;padding:14px}
 .card{border:2px solid transparent;border-radius:12px;overflow:hidden;background:#fff;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.06)}
 .card.ok{border-color:var(--clay);box-shadow:0 0 0 2px rgba(204,120,92,.25)}
 .card img{width:100%;height:150px;object-fit:cover;display:block;background:#eee}
 .meta{padding:7px 9px;font-size:12px;line-height:1.4}
 .meta .c{font-weight:700}.meta .x{color:#78716c;font-variant-numeric:tabular-nums}
 .tick{position:absolute;margin:6px;background:var(--clay);color:#fff;border-radius:999px;width:22px;height:22px;display:none;align-items:center;justify-content:center;font-size:13px}
 .card.ok .tick{display:flex}
</style></head><body>
<header>
 <b>Dataset review</b>
 <select id="city"></select>
 <button onclick="approveShown(true)">Approve all shown</button>
 <button onclick="approveShown(false)">Clear shown</button>
 <button class="primary" onclick="download()">Download approved.json</button>
 <span class="count" id="count"></span>
</header>
<div class="grid" id="grid"></div>
<script>
const DATA = __PAYLOAD__;
const approved = new Set(DATA.filter(d=>d.approved).map(d=>d.id));
const cityEl=document.getElementById('city'), gridEl=document.getElementById('grid'), countEl=document.getElementById('count');
const cities=['(all)',...[...new Set(DATA.map(d=>d.city))].sort()];
cityEl.innerHTML=cities.map(c=>`<option>${c}</option>`).join('');
cityEl.onchange=render;
function shown(){const c=cityEl.value;return DATA.filter(d=>c==='(all)'||d.city===c)}
function updateCount(){countEl.textContent=`${approved.size} approved / ${DATA.length} total`}
function toggle(id,card){if(approved.has(id)){approved.delete(id);card.classList.remove('ok')}else{approved.add(id);card.classList.add('ok')}updateCount()}
function approveShown(on){shown().forEach(d=>on?approved.add(d.id):approved.delete(d.id));render()}
function render(){
  gridEl.innerHTML='';
  for(const d of shown()){
    const card=document.createElement('div');card.className='card'+(approved.has(d.id)?' ok':'');
    card.innerHTML=`<div class="tick">✓</div><img loading="lazy" src="${d.url}"><div class="meta"><div class="c">${d.city}, ${d.country}</div><div class="x">${(+d.lat).toFixed(4)}, ${(+d.lng).toFixed(4)}</div></div>`;
    card.onclick=()=>toggle(d.id,card);
    gridEl.appendChild(card);
  }
  updateCount();
}
function download(){
  const blob=new Blob([JSON.stringify([...approved],null,0)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='approved.json';a.click();
}
render();
</script></body></html>"""
    out_html.write_text(html.replace("__PAYLOAD__", payload), encoding="utf-8")


def apply_approvals(manifest: Path, approved_path: Path) -> None:
    approved_ids = set(json.loads(approved_path.read_text(encoding="utf-8")))
    records = load_records(manifest)
    changed = 0
    for r in records:
        should = r.get("record_id") in approved_ids
        if bool(r.get("approved")) != should:
            r["approved"] = should
            r["verified"] = should
            changed += 1
    with manifest.open("w", encoding="utf-8") as f:
        for r in records:
            f.write(json.dumps({k: v for k, v in r.items() if v is not None}) + "\n")
    print(f"updated {changed} records; {len(approved_ids)} now approved in {manifest}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate a review gallery or apply approvals to a dataset manifest.")
    parser.add_argument("--manifest", type=str, default=str(DEFAULT_MANIFEST), help="Path to dataset.jsonl.")
    parser.add_argument("--out", type=str, default="", help="Output HTML path (default: review.html next to the manifest).")
    parser.add_argument("--apply", type=str, default="", help="Apply an approved.json (list of record_ids) back to the manifest.")
    args = parser.parse_args()

    manifest = Path(args.manifest)
    if not manifest.exists():
        raise SystemExit(f"manifest not found: {manifest}")

    if args.apply:
        apply_approvals(manifest, Path(args.apply))
        return

    records = load_records(manifest)
    out_html = Path(args.out) if args.out else manifest.parent / "review.html"
    write_gallery(records, out_html)
    print(f"wrote {out_html} ({len(records)} records)")
    print(f"open it, approve the good ones, Download approved.json, then:")
    print(f"  python build_review_gallery.py --manifest {manifest} --apply approved.json")


if __name__ == "__main__":
    main()
