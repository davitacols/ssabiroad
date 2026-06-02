# Contributing

## Where things go

The root is for **config only**. Don't drop scripts, notes, or scratch files there —
the repo was just cleaned up, let's keep it that way.

| Kind of file | Home |
| --- | --- |
| App code | `app/`, `components/`, `lib/` |
| Architecture / setup docs | `docs/` |
| Historical / one-off notes | `docs/notes/` (archive — not current truth) |
| Deployment & ML-ops scripts | `deploy/` |
| Operational scripts | `scripts/` (one-off dev scripts → `scripts/legacy/`) |
| Research | `paper/` |
| Test images | `public/buildings/`, `public/test-noexif/` |
| Throwaway scratch | `tmp/` (gitignored) |

## Design rules

The UI follows one system — keep new surfaces in it (details in
[ARCHITECTURE.md](ARCHITECTURE.md#design-system)):

- **Do**: League Spartan for headings, Manrope for body, JetBrains Mono for numbers/codes/eyebrows; warm stone +
  clay palette on the `#faf9f5` surface; bold headings; the bespoke icon set on brand
  surfaces; route results through the Evidence Panel.
- **Don't**: serif headings, decorative badge/eyebrow pills, emoji or a generic icon
  library on brand surfaces, cool slate greys, or confident coordinates the evidence
  can't defend. When recolouring an old page: `slate-→stone-`, `#020617/#0f172a→#1c1917`,
  `#334155→#57534e`, `#fbfbf8/#fcfcfa→#faf9f5`.

## Research/data integrity

Never fabricate metrics on `/research` or `/publications`. All numbers come from the
[paper](../paper/pic2nav-abstention-calibration-paper.md) and the production snapshot.

## Before you push

```bash
npx tsc --noEmit        # type-check (the build sets ignoreBuildErrors, so check yourself)
npm run lint
```

- Branch off `master`; don't commit straight to it.
- Never commit secrets. `.env*.local` and credential JSON are gitignored — keep it so.
- Keep commits focused; describe the *why*.
