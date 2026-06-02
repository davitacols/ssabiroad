# Show HN draft

A ready-to-edit launch post for Hacker News. **Lead with the contrarian, honest angle**
(abstention/calibration) — HN rewards technical honesty and punishes marketing. Every
number below is from [`paper/pic2nav-abstention-calibration-paper.md`](../../paper/pic2nav-abstention-calibration-paper.md)
and the production snapshot — **do not inflate them**.

---

## Title options (pick one)

1. **Show HN: A photo-geolocation system that tells you when it doesn't know**
2. **Show HN: Pic2Nav – find where a photo was taken, with a calibrated confidence**
3. **Show HN: I measured how often my geolocation model is confidently wrong**

> #1 is the strongest hook — the abstention angle is what no competitor (Google Lens,
> GeoSpy, Picarta) offers, and "knows when it doesn't know" is catnip for this crowd.

---

## Post body

> Pic2Nav takes a photo and tries to tell you where it was taken — but the part I
> actually care about is the opposite: knowing when *not* to answer.
>
> Most photo-geolocation tools confidently return a pin no matter what. In production
> that's dangerous: a wrong location is often worse than no location. So I built the
> system around abstention. Every result carries a calibrated confidence and an
> evidence trail — which signals fired (EXIF GPS, OCR'd signage, visual retrieval,
> scene reasoning), and whether it passed validation. When the evidence is thin, it
> says so instead of guessing.
>
> How it works: an image is routed through an evidence hierarchy — cheap deterministic
> signals first (GPS, readable text), then visual retrieval against a learned place
> memory, then a vision-language model for landmarks/scene cues — and a validation
> layer decides to answer or abstain.
>
> The honest part. This is early and the eval corpus is small, but the production data
> already shows why calibration matters. Across 63 verified user-feedback items, route
> reliability splits hard, and the most *confident* route is the least correct: the
> retrieval path reports a mean confidence above 1.0 while only ~58% of its
> feedback-bearing results were right. GPS-backed results were 100% (8/8). OCR/address
> resolution was 92% (35/38). That gap — confidence ≠ correctness — is the whole reason
> the system treats confidence as something to calibrate and exposes a graded answer
> (exact / bounded guess / evidence summary / ask-for-more / abstain) instead of a bare
> coordinate.
>
> What's weak: the held-out set is tiny (38 records, 14 places), so the accuracy numbers
> are directional, not benchmark-grade; retrieval is overconfident; and coverage is
> uneven by geography. I wrote it up as a preliminary calibration study rather than a
> "we solved geolocation" claim.
>
> Live demo (no signup, a few free scans), the write-up, and the per-method numbers are
> linked. Happy to go deep on the calibration methodology, the abstention taxonomy, or
> where it falls over. Feedback on the eval design especially welcome.
>
> Demo: https://pic2nav.com/camera · Research/numbers: https://pic2nav.com/research

---

## Author's first comment (post immediately after submitting)

> Author here. A few things I'd rather say up front than get caught on:
>
> - **Privacy.** Photo geolocation is doxxing-adjacent and I take that seriously. There
>   are rate limits, it's not built for targeting individuals, and abstention means it
>   won't manufacture a precise pin from a featureless photo. I'd genuinely like this
>   community's view on where the line should be.
> - **It's not magic.** With GPS in the EXIF it's trivial; the interesting cases are
>   storefronts (OCR), landmarks (scene reasoning), and places already in the retrieval
>   memory. Random interiors and generic scenes it will (correctly) abstain on.
> - **The numbers are small on purpose-shown.** I'd rather post a 14-place held-out set
>   and call it preliminary than cherry-pick. The production feedback (399 recognitions)
>   is selection-biased — people give feedback on surprising/wrong results more than
>   boring-correct ones.

---

## Anticipated questions → honest answers

| They'll ask | Answer honestly |
| --- | --- |
| "Isn't this just Google Lens?" | Lens guesses confidently and shows no reasoning. The differentiator is calibrated confidence + the evidence trail + abstention. Don't claim to beat Lens on raw recognition — you won't. |
| "How accurate is it?" | Be specific and bounded: on the 12-sample held-out set the retrieval path hit 100% within 10 km, but the corpus is tiny. GPS/OCR paths are reliable; the VLM/retrieval tails have continent-scale errors that abstention is meant to catch. |
| "Privacy / doxxing?" | Don't get defensive. Acknowledge it's real, point to rate limits + abstention + no individual targeting, and ask for input. |
| "What's the model?" | Hybrid: EXIF, Google Vision OCR, a CLIP/StreetCLIP retrieval service (NaviSense) with Pinecone + H3 geocells, and Claude for scene reasoning, behind a validation/abstention layer. |
| "Why is confidence >1.0?" | Own it — it's the exact bug the calibration study surfaced (raw scores not normalized to a probability). It's why the post exists. |
| "Self-hostable / API?" | API exists (free tier + keys). Be clear what's open vs hosted. |

## Don't

- Don't post numbers not in the paper.
- Don't say "AI-powered," "revolutionary," or compare favorably to Lens on accuracy.
- Don't hide the small corpus or the overconfidence finding — those *are* the story.
- Don't launch until: the demo is fast (latency work) and reliable (Vision billing, ML
  uptime). A flaky demo on the HN front page wastes the one shot.

## Timing
Tue–Thu, ~8–10am ET tends to land best. Be available to answer comments for the first
2–3 hours — engagement in the first hour drives ranking.
