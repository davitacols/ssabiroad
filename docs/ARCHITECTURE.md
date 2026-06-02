# Architecture

## The recognition pipeline

The live endpoint is [`app/api/location-recognition-v2/route.ts`](../app/api/location-recognition-v2/route.ts).
It routes an image through an **evidence hierarchy** and a final validation/abstention
gate. Quota enforcement wraps the whole thing in [`lib/api-usage.ts`](../lib/api-usage.ts).

| Step | Source | What it contributes | Notes |
| --- | --- | --- | --- |
| 1. EXIF / GPS | `piexifjs` + binary parse | Direct coordinates when valid | Most reliable, lowest coverage. Screenshots/chat apps strip it. |
| 2. OCR / text | Google Cloud Vision | Storefront signs, street names, addresses | Needs valid Vision credentials (see SETUP). |
| 3. Retrieval | NaviSense ML (`navisense-ml/`) | Match against learned place memory | Python service; can be overconfident — see "Calibration". |
| 4. Scene reasoning | Claude (`claude-haiku-4-5`) | Landmarks, business/address resolution, regional cues | Returns `confidence: 0` and abstains on unlocatable images. |
| 5. Validation | route-side logic | Accept / downgrade / reject the candidate | Where abstention happens. |

The route **fails closed**: if no step produces evidence strong enough to defend,
it abstains rather than emit a low-quality coordinate.

## Confidence & abstention

This is the heart of the system (and the [paper](../paper/pic2nav-abstention-calibration-paper.md)).
Confidence scores from different routes are **not naturally comparable** — a GPS fix,
an OCR address, a retrieval similarity, and a VLM guess mean different things. The
production snapshot shows the danger concretely: `navisense-ml` reports mean
confidence ~1.0 while only ~58% of its feedback-bearing results were correct.

So the system treats confidence as **calibrated** (empirical probability of being
correct within a radius), and exposes a **graded output space** instead of a binary
answer/null:

| Mode | Meaning |
| --- | --- |
| `exact_answer` | Strong evidence supports a single point |
| `bounded_guess` | A region/coordinate with an uncertainty radius |
| `evidence_summary` | Detected clues, but no defensible coordinate |
| `ask_for_more` | Recoverable — request GPS, a clearer sign, a second angle |
| `hard_abstain` | No location, with a reason tag |

Guardrails worth knowing about in the route: NaviSense confidence is clamped at the
source; `exact_match` results require grounding; the system does **not** self-train on
unverified predictions; and a Claude cross-check (`verifyExactMatchAgainstImage`)
catches confidently-wrong retrieval matches. (Example caught in the wild: a garage
door that NaviSense placed mid-Atlantic at 0.88 confidence — suppressed by the guard.)

## Design system

The UI is deliberately *not* "AI-slop." It is a premium, evidence-forward system:

- **Tokens** ([`tailwind.config.js`](../tailwind.config.js)): surface `#faf9f5`, warm
  **stone** neutrals, **clay** accent (`#cc785c` / ink `#bf5b3f` / soft `#f4e9e3` /
  line `#e7d4c9`).
- **Type**: League Spartan for headings (`--font-display`, applied to `h1`–`h6` via a
  base rule in `globals.css`); Manrope for body (`--font-sans`); JetBrains Mono
  (`--font-mono`) for all numeric readouts, codes, and eyebrows.
- **Signature component**: the **Evidence Panel**
  ([`components/ui/evidence-panel.tsx`](../components/ui/evidence-panel.tsx)) —
  confidence ring + evidence trail (EXIF/OCR/Retrieval/Validation lanes) + graded
  state chip. Same language drives the homepage gallery, the scanner result, and the
  `/research` calibration table.
- **Icons**: a bespoke line set ([`components/ui/icons.tsx`](../components/ui/icons.tsx)),
  not an icon library, on brand surfaces.

Surfaces on the system: home, scanner ([`components/pic2nav/camera-minimal-v3.tsx`](../components/pic2nav/camera-minimal-v3.tsx)),
`/api-access`, `/research`, `/publications`.

## NaviSense ML service

[`navisense-ml/`](../navisense-ml/) is a separate Python service: a CLIP/StreetCLIP
backbone, Pinecone vector retrieval, sphere-regression with great-circle loss, and H3
geocells. It's reached over HTTP from the recognition route with a timeout — if it's
down, recognition continues without it (and the route logs that any later location is
**not** to be labeled `navisense-ml`).

## Known tech debt (scoped cleanup)

- **TypeScript debt (~970 errors), masked by config.** [`next.config.mjs`](../next.config.mjs)
  sets `typescript.ignoreBuildErrors: true`, so the build never type-checks. A full
  `tsc --noEmit` surfaces ~973 errors (down from 1,422 after the 2026-06-01 dead-code
  prune + a toast-type fix). The remainder is a genuine type-safety paydown — auth
  routes, Prisma selects referencing non-existent columns like `username`, `unknown`
  catch variables, `ContentBlock.text`. To check a *specific* file is clean:
  `npx tsc --noEmit | grep <file>`.
- **Dead component variants — pruned (2026-06-01).** `components/pic2nav/` went from
  46 → 11 files: the never-imported barrel `index.ts` and ~36 dead `camera-*`/
  `dashboard-*` variants were removed (no broken imports; ~404 type errors cleared).
  All 11 survivors are live. Adjacent dead code still lingering: non-route alternate
  pages (`app/page-simple.tsx`, `app/dashboard/check.tsx`) which keep `dashboard.tsx`
  alive — a deeper wave for later.
- **Old recognition routes.** `app/api/location-recognition/` (v1) predates v2 and is
  largely superseded.
- **Prisma version skew.** Client `6.11.1` vs a newer CLI can throw P1012 on
  `migrate` — pin the CLI to match (`npm i -D prisma@6.11.1`) for local migrations.
