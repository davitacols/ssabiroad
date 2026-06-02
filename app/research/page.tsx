import Link from "next/link"
import {
  ArrowRight,
  BookOpen,
  Camera,
  Database,
  Globe2,
  Layers3,
  MapPinned,
  Microscope,
  Route,
} from "lucide-react"
import { Button } from "@/components/ui/button"

const snapshotStats = [
  { value: "399", label: "stored recognitions in the live system" },
  { value: "88.73%", label: "positive rate across feedback-bearing records" },
  { value: "99", label: "vectors in the deployed baseline index" },
  { value: "14", label: "unique places in the current place-grouped held-out split" },
]

// Real per-method feedback slice from the 2026-04-01 production snapshot (paper §5.1).
// Ordered by mean confidence so the calibration gap reads top-down: the most
// confident route (navisense-ml) is also the least correct.
const methodReliability = [
  { method: "navisense-ml", items: "12", positive: "58.3%", confidence: "1.00", note: "Retrieval acceptance — the overconfidence case", flag: true },
  { method: "piexifjs-gps", items: "8", positive: "100%", confidence: "0.98", note: "EXIF GPS — direct metadata", flag: false },
  { method: "navisense-location-claude-name", items: "3", positive: "100%", confidence: "0.97", note: "Retrieval + name resolution", flag: false },
  { method: "claude-address-search", items: "38", positive: "92.1%", confidence: "0.90", note: "OCR + address resolution", flag: false },
  { method: "claude-immediate-uk", items: "4", positive: "100%", confidence: "0.85", note: "Regional scene reasoning", flag: false },
]

// The paper's graded-uncertainty output space (§8.2) — the same ladder the
// product's Evidence Panel renders as exact / strong / approximate / abstained.
const gradedModes = [
  { tag: "exact_answer", title: "Exact answer", text: "Strong evidence supports a single point, returned with calibrated confidence." },
  { tag: "bounded_guess", title: "Bounded guess", text: "Useful but not exact — a region or coordinate with an uncertainty radius." },
  { tag: "evidence_summary", title: "Evidence summary", text: "Detected clues without a coordinate. The system explains what it sees." },
  { tag: "ask_for_more", title: "Ask for more", text: "Recoverable uncertainty — request GPS, a clearer sign, or a second angle." },
  { tag: "hard_abstain", title: "Hard abstain", text: "No location returned, with a reason tag. An honest no-clue case." },
]

const researchTracks = [
  {
    icon: Route,
    title: "Hybrid inference routing",
    text: "The product is designed around evidence hierarchy: direct signals first, broader reasoning only when the image actually needs it.",
  },
  {
    icon: Database,
    title: "Feedback-driven retrieval memory",
    text: "Recognitions, confirmations, and corrections are persisted so the system can improve as an operational memory, not just a static model.",
  },
  {
    icon: Layers3,
    title: "Backbone experiments",
    text: "We test stronger vision backbones against the production CLIP baseline using deterministic place-grouped held-out evaluation.",
  },
]

const systemLayers = [
  {
    label: "Direct evidence",
    title: "EXIF GPS and visible-address shortcuts",
    text: "The route checks deterministic signals first so the stack can return precise results without unnecessary model escalation.",
  },
  {
    label: "Retrieval and priors",
    title: "NaviSense V3",
    text: "The ML service combines image embeddings, retrieval memory, and geospatial priors to narrow candidates before route-side validation.",
  },
  {
    label: "Scene reasoning",
    title: "Claude and Google Vision",
    text: "When evidence is partial or messy, OCR, landmark hints, phone numbers, and scene-country reasoning become part of the decision path.",
  },
]

const evaluationCards = [
  {
    label: "Production baseline",
    title: "CLIP ViT-B/32",
    body: "The current deployed baseline is still the safer production default, but the direct geolocation head remains weak in absolute terms.",
    metrics: [
      "Geolocation avg error: 1374.29 km",
      "NaviSense V3 avg error: 36.14 km",
      "Within 10 km: 25%",
      "Vectors in index: 99",
    ],
  },
  {
    label: "Experiment service",
    title: "StreetCLIP",
    body: "The first controlled backbone comparison shows a clear gain on the retrieval-driven path, even though the canonical corpus is still small.",
    metrics: [
      "Geolocation avg error: 1190.10 km",
      "NaviSense V3 avg error: 5.96 km",
      "Within 10 km: 100%",
      "Vectors in index: 45",
    ],
  },
]

const evidenceNotes = [
  "The strongest current production path is still hybrid orchestration rather than a solved end-to-end geolocation regressor.",
  "Claude-assisted address resolution currently outperforms direct ML acceptance in user-confirmed feedback-bearing production cases.",
  "The held-out comparison is more honest than the earlier tiny diagnostic slice, but it is still directional rather than benchmark-grade proof.",
]

const publicationLinks = [
  {
    title: "Working paper",
    description: "A systems paper framing Pic2Nav as a deployable hybrid photo geolocation stack.",
    href: "/publications",
    cta: "Read publication notes",
  },
  {
    title: "Datasets and corpora",
    description: "The project is moving toward stronger canonical evaluation and better place-grouped testing discipline.",
    href: "/datasets",
    cta: "Explore datasets",
  },
  {
    title: "API and product surface",
    description: "The research stack stays close to the actual interface rather than living separately from the product.",
    href: "/api-access",
    cta: "View API access",
  },
]

export default function ResearchPage() {
  return (
    <div className="min-h-screen bg-[#f8f9fa]" style={{ color: "#1c1917" }}>
      <nav className="sticky top-0 z-50 border-b border-stone-900/8 bg-[#f8f9fa]/92 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <img src="/pic2nav.png" alt="Pic2Nav" className="h-9 w-auto sm:h-10" />
            <div className="hidden sm:block">
              <p className="text-[11px] uppercase tracking-[0.28em] text-stone-700">Pic2Nav</p>
              <p className="text-sm font-medium text-stone-950">Research</p>
            </div>
          </Link>

          <div className="hidden items-center gap-8 text-sm text-stone-700 lg:flex">
            <Link href="/research" className="font-medium text-stone-950">
              Research
            </Link>
            <Link href="/publications" className="font-medium transition hover:text-stone-950">
              Publications
            </Link>
            <Link href="/datasets" className="font-medium transition hover:text-stone-950">
              Datasets
            </Link>
            <Link href="/api-access" className="font-medium transition hover:text-stone-950">
              API Access
            </Link>
          </div>

          <Button
            variant="outline"
            className="rounded-full !border-stone-900 !bg-white px-4 !text-stone-950 hover:!bg-stone-900 hover:!text-white"
            asChild
          >
            <Link href="/camera">Open demo</Link>
          </Button>
        </div>
      </nav>

      <main>
        <section className="mx-auto max-w-7xl px-4 pb-20 pt-14 sm:px-6 sm:pb-24 sm:pt-20">
          <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="max-w-3xl rounded-[2rem] border border-stone-900/8 bg-white p-6  sm:p-8">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-clay-ink">Calibration &amp; abstention</p>
              <h1
                className="mt-6 text-balance text-5xl font-bold leading-[0.95] tracking-[-0.04em] sm:text-6xl lg:text-7xl"
                style={{ color: "#1c1917" }}
              >
                The hard part isn&rsquo;t finding the place. It&rsquo;s knowing when you can&rsquo;t.
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-8 text-stone-700 sm:text-xl">
                Pic2Nav treats abstention as a first-class behavior. We measure coverage, precision
                when it answers, calibration error, and the cost of staying silent &mdash; because a
                wrong location is often worse than none at all.
              </p>

              <div className="mt-10 flex flex-col gap-3 sm:flex-row">
                <Button
                  className="group rounded-full !bg-stone-950 px-6 py-6 text-base !text-white hover:!bg-stone-800"
                  asChild
                >
                  <Link href="/camera">
                    Try the live workflow
                    <ArrowRight className="ml-2 h-4 w-4 transition group-hover:translate-x-1" />
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  className="rounded-full !border-stone-400 !bg-white px-6 py-6 text-base !text-stone-950 hover:!border-stone-900 hover:!bg-stone-50"
                  asChild
                >
                  <Link href="/publications">Read publication notes</Link>
                </Button>
              </div>
            </div>

            <div className="rounded-[2rem] border border-stone-900/8 bg-white p-6  sm:p-8">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-clay-ink">Current snapshot</p>
              <h2 className="mt-3 text-3xl font-medium tracking-[-0.03em] text-stone-950">
                Measured from the live system on April 1, 2026
              </h2>
              <div className="mt-8 grid gap-5 sm:grid-cols-2">
                {snapshotStats.map((stat) => (
                  <div key={stat.label} className="rounded-[1.4rem] border border-stone-900/8 bg-[#f8f9fa] p-5">
                    <p className="font-mono text-3xl font-bold tracking-[-0.03em] text-stone-950">{stat.value}</p>
                    <p className="mt-2 text-sm leading-6 text-stone-700">{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-3xl">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-clay-ink">Graded uncertainty</p>
            <h2 className="mt-4 text-4xl font-bold tracking-[-0.04em] text-stone-900 sm:text-5xl">
              Not one answer or none. Five honest ways to respond.
            </h2>
            <p className="mt-4 text-lg leading-8 text-stone-600">
              The paper reframes abstention from a binary null into a graded interface. The product
              renders the same ladder &mdash; every result in the gallery and the scanner carries one
              of these states, not a bare coordinate.
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            {gradedModes.map((mode, i) => (
              <div key={mode.tag} className="flex flex-col rounded-[1.4rem] border border-stone-900/10 bg-white p-5">
                <span className="font-mono text-[11px] font-bold text-stone-300">{String(i + 1).padStart(2, "0")}</span>
                <span className="mt-3 inline-flex w-fit rounded-full bg-clay-soft px-2.5 py-1 font-mono text-[11px] font-bold text-clay-ink">{mode.tag}</span>
                <p className="mt-3 text-base font-bold text-stone-900">{mode.title}</p>
                <p className="mt-1.5 text-sm leading-6 text-stone-600">{mode.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-stone-900/8 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
            <div className="max-w-3xl">
              <p className="text-xs uppercase tracking-[0.32em] text-stone-700">Research tracks</p>
              <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] text-stone-950 sm:text-5xl">
                Three things we are actually working on.
              </h2>
              <p className="mt-4 text-lg leading-8 text-stone-700">
                The research page should describe the current system honestly: what is strong,
                what is experimental, and where the product and model stack currently meet.
              </p>
            </div>

            <div className="mt-12 grid gap-5 lg:grid-cols-3">
              {researchTracks.map((track) => (
                <div key={track.title} className="rounded-[1.75rem] border border-stone-900/8 bg-[#f8f9fa] p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-900/10 text-stone-900">
                    <track.icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 text-2xl font-medium tracking-[-0.03em] text-stone-950">
                    {track.title}
                  </h3>
                  <p className="mt-3 text-base leading-7 text-stone-700">{track.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mb-10 max-w-3xl">
            <p className="text-xs uppercase tracking-[0.32em] text-stone-700">System program</p>
            <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] text-stone-950 sm:text-5xl">
              The stack is organized around evidence, not hype.
            </h2>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {systemLayers.map((layer) => (
              <div key={layer.title} className="rounded-[1.75rem] border border-stone-900/8 bg-white p-6">
                <p className="text-[11px] uppercase tracking-[0.28em] text-stone-700">{layer.label}</p>
                <h3 className="mt-4 text-2xl font-medium tracking-[-0.03em] text-stone-950">
                  {layer.title}
                </h3>
                <p className="mt-3 text-base leading-7 text-stone-700">{layer.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="max-w-xl">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-clay-ink">Why calibration</p>
              <h2 className="mt-4 text-4xl font-bold tracking-[-0.04em] text-stone-900 sm:text-5xl">
                Confidence and correctness are not the same number.
              </h2>
              <p className="mt-5 text-lg leading-8 text-stone-600">
                Across 63 verified feedback items in the production snapshot, route reliability splits
                sharply. The most confident route is the least correct:{" "}
                <span className="font-bold text-stone-900">navisense-ml</span> reports a mean confidence
                above 1.0 while only 58% of feedback-bearing cases were right.
              </p>
              <p className="mt-4 text-base leading-7 text-stone-600">
                That gap is the whole argument for calibrated, method-aware confidence &mdash; and for
                abstaining when the evidence can&rsquo;t carry the claim.
              </p>
            </div>

            <div className="overflow-hidden rounded-[1.6rem] border border-stone-900/10 bg-white">
              <div className="grid grid-cols-[1fr_auto_auto] gap-4 border-b border-stone-900/[0.08] bg-[#f8f9fa] px-5 py-3 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-stone-400">
                <span>Method</span>
                <span className="text-right">Correct</span>
                <span className="text-right">Mean conf.</span>
              </div>
              {methodReliability.map((row) => (
                <div
                  key={row.method}
                  className={`grid grid-cols-[1fr_auto_auto] items-center gap-4 border-b border-stone-900/[0.05] px-5 py-4 last:border-0 ${row.flag ? "bg-clay-soft/40" : ""}`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[13px] font-bold text-stone-900">{row.method}</p>
                    <p className="mt-0.5 text-[12px] leading-5 text-stone-500">{row.note} · {row.items} items</p>
                  </div>
                  <span className={`text-right font-mono text-sm font-bold ${row.flag ? "text-clay-ink" : "text-stone-900"}`}>{row.positive}</span>
                  <span className="text-right font-mono text-sm font-bold text-stone-500">{row.confidence}</span>
                </div>
              ))}
              <p className="px-5 py-3 font-mono text-[10px] text-stone-400">Production snapshot · 2026-04-01 · feedback-bearing records only</p>
            </div>
          </div>
        </section>

        <section className="border-y border-stone-900/8 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
            <div className="grid gap-10 lg:grid-cols-[0.92fr_1.08fr]">
              <div className="max-w-2xl">
                <p className="text-xs uppercase tracking-[0.32em] text-stone-700">Backbone evaluation</p>
                <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] text-stone-950 sm:text-5xl">
                  StreetCLIP is the first experiment that clearly moved the retrieval path.
                </h2>
                <p className="mt-5 text-lg leading-8 text-stone-700">
                  We now have a deterministic place-grouped held-out evaluation from 38 canonical
                  records spanning 14 unique places. That split is still small, but it is much more
                  honest than the earlier tiny diagnostic slice.
                </p>

                <div className="mt-8 space-y-4">
                  {evidenceNotes.map((note) => (
                    <div key={note} className="flex gap-4 rounded-[1.5rem] border border-stone-900/8 bg-[#f8f9fa] p-5">
                      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-950 text-white">
                        <Microscope className="h-4 w-4" />
                      </div>
                      <p className="text-base leading-7 text-stone-700">{note}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-5">
                {evaluationCards.map((card) => (
                  <div key={card.title} className="rounded-[1.75rem] border border-stone-900/8 bg-white p-6">
                    <p className="text-[11px] uppercase tracking-[0.28em] text-stone-700">{card.label}</p>
                    <h3 className="mt-3 text-3xl font-medium tracking-[-0.03em] text-stone-950">
                      {card.title}
                    </h3>
                    <p className="mt-3 text-base leading-7 text-stone-700">{card.body}</p>
                    <div className="mt-6 grid gap-3 sm:grid-cols-2">
                      {card.metrics.map((metric) => (
                        <div key={metric} className="rounded-2xl border border-stone-900/8 bg-[#f8f9fa] px-4 py-3 text-sm leading-6 text-stone-800">
                          {metric}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mb-10 max-w-3xl">
            <p className="text-xs uppercase tracking-[0.32em] text-stone-700">Outputs</p>
            <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] text-stone-950 sm:text-5xl">
              Publications, datasets, and the product surface stay connected.
            </h2>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {publicationLinks.map((item, index) => (
              <div key={item.title} className="rounded-[1.75rem] border border-stone-900/8 bg-white p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-900/10 text-stone-900">
                  {index === 0 ? <BookOpen className="h-5 w-5" /> : index === 1 ? <Database className="h-5 w-5" /> : <Globe2 className="h-5 w-5" />}
                </div>
                <h3 className="mt-5 text-2xl font-medium tracking-[-0.03em] text-stone-950">
                  {item.title}
                </h3>
                <p className="mt-3 text-base leading-7 text-stone-700">{item.description}</p>
                <Button
                  variant="outline"
                  className="mt-6 rounded-full !border-stone-400 !bg-white !text-stone-950 hover:!border-stone-900 hover:!bg-stone-50"
                  asChild
                >
                  <Link href={item.href}>{item.cta}</Link>
                </Button>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-stone-900/8 bg-white">
          <div className="mx-auto grid max-w-7xl gap-6 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1fr_0.95fr]">
            <div className="rounded-[2rem] border border-stone-900/8 bg-[#f8f9fa] p-8 sm:p-10">
              <p className="text-xs uppercase tracking-[0.32em] text-stone-700">Next step</p>
              <h2 className="mt-4 max-w-2xl text-4xl font-semibold tracking-[-0.04em] text-stone-950 sm:text-5xl">
                Test the research stack on real images.
              </h2>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-stone-700">
                The cleanest way to understand Pic2Nav is still to use it: upload an image, inspect
                the evidence path, and review how the system handles confidence and failure.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button
                  className="group rounded-full !bg-stone-950 px-6 py-6 text-base !text-white hover:!bg-stone-800"
                  asChild
                >
                  <Link href="/camera">
                    Open demo
                    <ArrowRight className="ml-2 h-4 w-4 transition group-hover:translate-x-1" />
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  className="rounded-full !border-stone-400 !bg-white px-6 py-6 text-base !text-stone-950 hover:!border-stone-900 hover:!bg-stone-50"
                  asChild
                >
                  <Link href="/api-access">Explore API access</Link>
                </Button>
              </div>
            </div>

            <div className="rounded-[2rem] border border-stone-900/8 bg-white p-8 sm:p-10">
              <p className="text-xs uppercase tracking-[0.32em] text-stone-700">Current stance</p>
              <h3 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-stone-950">
                Honest about what is solved, and what is not.
              </h3>
              <p className="mt-4 text-base leading-7 text-stone-700">
                The research page now reflects the actual paper and live measurements: strong
                hybrid orchestration, improving retrieval, and a geolocation head that still needs
                better data and stronger evaluation.
              </p>
              <div className="mt-6 rounded-[1.5rem] border border-stone-900/8 bg-[#f8f9fa] p-5">
                <p className="text-sm leading-7 text-stone-800">
                  Pic2Nav is best understood as a deployable geolocation stack for messy real-world
                  photographs, not as a single solved benchmark model.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
