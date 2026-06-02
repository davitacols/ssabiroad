"use client"

import Head from "next/head"
import Link from "next/link"
import dynamic from "next/dynamic"
import {
  ArrowRight,
  Focus,
  Layers,
  Shield,
} from "@/components/ui/icons"
import { ResultCard, EvidencePanel } from "@/components/ui/evidence-panel"
import { NewsletterSignup } from "@/components/newsletter-signup"
import { SiteHeader } from "@/components/site-header"
import { SiteFooter } from "@/components/site-footer"
import { seoConfig } from "@/lib/seo-config"

// 3D vector point-cloud for the hero (WebGL, client-only).
const HeroVectorField = dynamic(() => import("@/components/ui/hero-vector-field"), { ssr: false })

const proofPoints = [
  { value: "Hybrid stack", label: "EXIF, OCR, vector retrieval, and scene reasoning in one routed pass." },
  { value: "Knows when to stop", label: "Uncertain results trigger review instead of a hallucinated coordinate." },
  { value: "Learns from use", label: "Verified corrections feed straight back into retrieval memory." },
]

const examples = [
  { image: "/buildings/venchi.jpg", name: "Venchi", address: "Broadwick St, Soho, London W1", lat: 51.5137, lng: -0.1372, confidence: 0.94, method: "OCR + address" },
  { image: "/buildings/seacoast.jpg", name: "Seacoast Bank", address: "Quadrille Blvd, West Palm Beach, FL", lat: 26.7113, lng: -80.0537, confidence: 0.96, method: "OCR + address" },
  { image: "/buildings/more-london.jpg", name: "More London Riverside", address: "Tooley St, London SE1", lat: 51.5045, lng: -0.0813, confidence: 0.91, method: "night OCR" },
  { image: "/buildings/smyths.jpg", name: "Smyths Toys", address: "Out-of-town retail park, UK", lat: 53.4631, lng: -2.2913, confidence: 0.88, method: "logo + scene" },
  { image: "/buildings/tortoise.jpg", name: "Tortoise One", address: "740 Evernia St, West Palm Beach, FL", lat: 26.709, lng: -80.0561, confidence: 0.87, method: "OCR + scene" },
  { image: "/buildings/utility-warehouse.jpg", name: "Utility Warehouse", address: "The Hyde, London NW9", lat: 51.5862, lng: -0.2474, confidence: 0.9, method: "retrieval" },
]

const steps = [
  {
    n: "01",
    icon: Focus,
    title: "Read the signals",
    text: "EXIF coordinates, OCR'd signs and addresses, phone numbers, and landmark cues are read from the image first — the cheapest, most direct evidence.",
  },
  {
    n: "02",
    icon: Layers,
    title: "Route the evidence",
    text: "Vector retrieval and scene reasoning are brought in only when the direct signals are missing or noisy — not on every request.",
  },
  {
    n: "03",
    icon: Shield,
    title: "Validate, then answer",
    text: "Candidates pass geofence and confidence checks. Low-confidence results ask for review instead of returning a confident guess.",
  },
]

export default function HomePage() {
  const structuredDataArray = [
    seoConfig.webApplicationSchema,
    seoConfig.organizationSchema,
    seoConfig.faqSchema,
  ]

  return (
    <>
      <Head>
        <link rel="canonical" href="https://pic2nav.com" />
      </Head>

      {structuredDataArray.map((schema, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}

      <div className="min-h-screen bg-[#f8f9fa] text-zinc-900 antialiased">
        {/* Header */}
        <SiteHeader />

        <main>
          {/* Hero */}
          <section className="px-5 pb-14 pt-16 sm:px-6 sm:pb-20 sm:pt-24">
            <div className="mx-auto max-w-6xl">
              <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:gap-10">
                <div className="max-w-2xl">
                  <h1 className="text-balance text-[2.4rem] font-bold leading-[1.05] tracking-[-0.03em] text-zinc-900 sm:text-[3rem] lg:text-[3.5rem]">
                    Find where any <span className="text-[#1B4DFF]">photo</span> was taken &mdash; and prove it.
                  </h1>
                  <p className="mt-6 max-w-xl text-[1.08rem] leading-8 text-zinc-600 sm:text-[1.18rem]">
                    <span className="font-bold text-zinc-900">Evidence, not guesses.</span> Pic2Nav reads metadata, signage, and scene context, routes it through retrieval and validation, and returns a location it can defend &mdash; or tells you, plainly, when it can&rsquo;t.
                  </p>
                  <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                    <Link href="/camera" className="group inline-flex items-center justify-center gap-2 rounded-none bg-[#1B4DFF] px-7 py-3.5 text-[15px] font-bold text-white transition hover:bg-[#1539CC]">
                      Try the scanner
                      <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                    </Link>
                    <Link href="/research" className="inline-flex items-center justify-center rounded-none border border-zinc-900/15 bg-white px-7 py-3.5 text-[15px] font-bold text-zinc-800 transition hover:border-zinc-900/30">
                      Read the research
                    </Link>
                  </div>
                </div>
                <div className="relative hidden h-[400px] w-full lg:block lg:h-[460px]">
                  <HeroVectorField />
                </div>
              </div>

              {/* Proof band — bordered hairline stat strip */}
              <div className="mt-16 grid gap-px border border-zinc-900/10 bg-zinc-900/10 sm:mt-20 sm:grid-cols-3">
                {proofPoints.map((point) => (
                  <div key={point.value} className="bg-white px-6 py-6">
                    <dt className="text-[1.05rem] font-bold tracking-tight text-zinc-900">{point.value}</dt>
                    <dd className="mt-1.5 text-[13px] leading-6 text-zinc-500">{point.label}</dd>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Showcase: photo to address */}
          <section className="mx-auto max-w-6xl px-5 py-16 sm:px-6 sm:py-20">
            <div className="max-w-2xl">
              <p className="text-[12px] font-mono font-medium uppercase tracking-[0.16em] text-[#1B4DFF]">From photo to address</p>
              <h2 className="mt-3 text-[2rem] font-bold tracking-tight text-zinc-900 sm:text-[2.5rem]">See it resolve real places.</h2>
              <p className="mt-4 text-[1.02rem] leading-8 text-zinc-600">
                Storefronts, streets, and landmarks — each photo returns a name, a street address, a confidence score, and the evidence path that got there.
              </p>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {examples.map((ex) => (
                <ResultCard key={ex.name} {...ex} />
              ))}
            </div>
            <div className="mt-10">
              <Link href="/camera" className="group inline-flex items-center gap-2 rounded-none bg-[#1B4DFF] px-6 py-3.5 text-[15px] font-bold text-[#f8f9fa] transition hover:bg-[#1539CC]">
                Try it on your photo
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </Link>
            </div>
          </section>

          {/* Evidence trail */}
          <section className="border-y border-zinc-900/[0.07] bg-white py-16 sm:py-20">
            <div className="mx-auto max-w-6xl px-5 sm:px-6">
              <div className="grid items-center gap-12 lg:grid-cols-[0.92fr_1.08fr]">
                <div className="max-w-xl">
                  <p className="text-[12px] font-mono font-medium uppercase tracking-[0.16em] text-[#1B4DFF]">The evidence trail</p>
                  <h2 className="mt-3 text-[2rem] font-bold tracking-tight text-zinc-900 sm:text-[2.5rem]">Every result shows its work.</h2>
                  <p className="mt-4 text-[1.02rem] leading-8 text-zinc-600">
                    No black box. Each location comes with the exact lanes that fired — what the metadata held, what the signs read, what matched, and whether it passed validation — plus a calibrated confidence score you can actually trust.
                  </p>
                  <Link href="/camera" className="mt-7 inline-flex items-center gap-2 rounded-none bg-[#1B4DFF] px-5 py-3 text-[14px] font-bold text-white transition hover:bg-[#1539CC]">
                    Run your own
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
                <EvidencePanel
                  image="/buildings/venchi.jpg"
                  name="Venchi"
                  address="Broadwick St, Soho, London W1"
                  lat={51.5137}
                  lng={-0.1372}
                  confidence={0.94}
                  method="OCR + address validation"
                  mapHref="https://www.google.com/maps/search/?api=1&query=51.5137,-0.1372"
                  lanes={[
                    { label: "EXIF", detail: "No embedded GPS", state: "miss" },
                    { label: "OCR", detail: 'Read "Broadwick Street W1"', state: "hit" },
                    { label: "Retrieval", detail: "3 nearby candidates", state: "hit" },
                    { label: "Validation", detail: "Geofence check passed", state: "hit" },
                  ]}
                  className="border border-zinc-900/10"
                />
              </div>
            </div>
          </section>

          {/* How it works */}
          <section className="mx-auto max-w-6xl px-5 py-16 sm:px-6 sm:py-20">
            <div className="max-w-2xl">
              <p className="text-[12px] font-mono font-medium uppercase tracking-[0.16em] text-[#1B4DFF]">How it works</p>
              <h2 className="mt-3 text-[2rem] font-bold tracking-tight text-zinc-900 sm:text-[2.5rem]">A routed pipeline, not a single guess.</h2>
              <p className="mt-4 text-[1.02rem] leading-8 text-zinc-600">
                Every image runs through three stages: cheap and direct evidence first, heavier models only when needed, and a validation gate before anything is returned.
              </p>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {steps.map((step) => (
                <div key={step.n} className="rounded-none border border-zinc-900/10 bg-white p-6">
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-none border border-zinc-900/15 text-[#1B4DFF]">
                      <step.icon className="h-[1.35rem] w-[1.35rem]" />
                    </div>
                    <span className="text-[15px] text-zinc-300">{step.n}</span>
                  </div>
                  <h3 className="mt-5 text-[17px] font-bold text-zinc-900">{step.title}</h3>
                  <p className="mt-2 text-[14px] leading-6 text-zinc-600">{step.text}</p>
                </div>
              ))}
            </div>
          </section>

          {/* CTA + newsletter */}
          <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-6">
            <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="flex flex-col justify-between gap-9 overflow-hidden rounded-none bg-zinc-900 p-8 text-[#f8f9fa] sm:p-10">
                <div>
                  <p className="text-[12px] font-mono font-medium uppercase tracking-[0.16em] text-[#9DB2FF]">Run it yourself</p>
                  <h3 className="mt-3 text-[1.6rem] font-bold tracking-tight sm:text-[2rem]">Drop in a photo and watch the pipeline resolve it.</h3>
                  <p className="mt-3 max-w-lg text-[14px] leading-7 text-zinc-300">
                    Upload an image or capture live to see EXIF recovery, OCR, retrieval, and validation resolve a location — confidence and all.
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link href="/camera" className="group inline-flex items-center justify-center gap-2 rounded-none bg-[#f8f9fa] px-6 py-3.5 text-[15px] font-bold text-zinc-900 transition hover:bg-white">
                    Open the camera console
                    <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  </Link>
                  <Link href="/api-access" className="inline-flex items-center justify-center rounded-none border border-white/15 bg-white/5 px-6 py-3.5 text-[15px] font-bold text-[#f8f9fa] transition hover:bg-white/10">
                    Get API access
                  </Link>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-6 rounded-none border border-zinc-900/10 bg-white p-8 sm:p-10">
                <div>
                  <p className="text-[12px] font-mono font-medium uppercase tracking-[0.16em] text-[#1B4DFF]">Stay in the loop</p>
                  <h3 className="mt-3 text-[1.6rem] font-bold tracking-tight text-zinc-900 sm:text-[2rem]">Updates on benchmarks &amp; releases.</h3>
                  <p className="mt-3 text-[14px] leading-7 text-zinc-600">
                    New datasets, evaluation results, and model releases — no noise.
                  </p>
                </div>
                <NewsletterSignup />
              </div>
            </div>
          </section>
        </main>

        {/* Footer */}
        <SiteFooter />
      </div>
    </>
  )
}
