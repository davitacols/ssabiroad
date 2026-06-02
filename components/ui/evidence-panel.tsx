import Link from "next/link"
import { ArrowRight, Pin } from "@/components/ui/icons"

export interface EvidenceLane {
  label: string
  detail: string
  state?: "hit" | "miss"
}

export interface EvidenceResult {
  image?: string
  name?: string
  address?: string
  lat?: number
  lng?: number
  confidence?: number // 0..1
  method?: string
  lanes?: EvidenceLane[]
}

// Calibrated confidence → tone + graded label. The whole component's color and
// copy come from here, so "exact / approximate / needs review" stays consistent.
function tone(confidence: number) {
  if (confidence >= 0.9) return { label: "Exact match", ring: "text-emerald-500", chipBg: "bg-emerald-50", chipText: "text-emerald-800", dot: "bg-emerald-500" }
  if (confidence >= 0.7) return { label: "Strong lead", ring: "text-lime-500", chipBg: "bg-lime-50", chipText: "text-lime-800", dot: "bg-lime-500" }
  if (confidence >= 0.5) return { label: "Approximate", ring: "text-amber-500", chipBg: "bg-amber-50", chipText: "text-amber-800", dot: "bg-amber-500" }
  return { label: "Needs review", ring: "text-clay", chipBg: "bg-clay-soft", chipText: "text-clay-ink", dot: "bg-clay" }
}

function formatCoords(lat?: number, lng?: number, dp = 4) {
  if (typeof lat !== "number" || typeof lng !== "number") return null
  return `${lat.toFixed(dp)}, ${lng.toFixed(dp)}`
}

export function ConfidenceRing({ value, size = 46 }: { value: number; size?: number }) {
  const pct = Math.round(value * 100)
  const stroke = 3
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const t = tone(value)
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-stone-200" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${(circ * value).toFixed(2)} ${circ.toFixed(2)}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        className={`${t.ring} stroke-current`}
      />
      <text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" className="fill-stone-900 font-mono text-[12px] font-bold">{pct}</text>
    </svg>
  )
}

// Compact card — used in the homepage gallery and any "located place" grid.
export function ResultCard({ image, name, address, lat, lng, confidence = 0, method }: EvidenceResult) {
  const t = tone(confidence)
  const coords = formatCoords(lat, lng)
  return (
    <div className="overflow-hidden rounded-[1.4rem] border border-stone-900/10 bg-white transition hover:border-clay-line">
      <div className="relative aspect-[4/3]">
        {image && <img src={image} alt={name || "Located place"} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-[center_38%]" />}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_58%,rgba(28,25,23,0.4))]" />
        <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 shadow-sm backdrop-blur">
          <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />
          <span className="font-mono text-[12px] font-bold text-stone-900">{Math.round(confidence * 100)}%</span>
        </div>
      </div>
      <div className="p-5">
        <p className="text-[16px] font-bold text-stone-900">{name}</p>
        <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-5 text-stone-500">
          <Pin className="mt-px h-4 w-4 shrink-0 text-clay" />
          {address}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-stone-900/[0.06] pt-3">
          {coords && <span className="font-mono text-[11px] text-stone-400">{coords}</span>}
          {method && <span className="font-mono text-[11px] font-bold text-stone-400">via {method}</span>}
        </div>
      </div>
    </div>
  )
}

// Full panel — the signature surface for the scanner result and result permalinks.
export function EvidencePanel({
  image,
  name,
  address,
  lat,
  lng,
  confidence = 0,
  method,
  lanes,
  mapHref,
  className = "",
}: EvidenceResult & { mapHref?: string; className?: string }) {
  const t = tone(confidence)
  const coords = formatCoords(lat, lng, 6)
  return (
    <div className={`overflow-hidden rounded-[1.6rem] border border-stone-900/10 bg-white ${className}`}>
      {image && (
        <div className="relative aspect-[16/10]">
          <img src={image} alt={name || "Located place"} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgba(28,25,23,0.55))]" />
        </div>
      )}
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[20px] font-bold leading-tight text-stone-900">{name || "Location found"}</p>
            <p className="mt-1.5 flex items-start gap-1.5 text-[14px] leading-6 text-stone-500">
              <Pin className="mt-0.5 h-4 w-4 shrink-0 text-clay" />
              {address || "Address unavailable"}
            </p>
            {coords && <p className="mt-2 font-mono text-[12px] text-stone-400">{coords}</p>}
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <ConfidenceRing value={confidence} />
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${t.chipBg} ${t.chipText}`}>{t.label}</span>
          </div>
        </div>

        {lanes && lanes.length > 0 && (
          <div className="mt-5 border-t border-stone-900/[0.06] pt-4">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-stone-400">Evidence</p>
            <ul className="mt-3 space-y-2.5">
              {lanes.map((lane) => (
                <li key={lane.label} className="flex items-center gap-3 text-[13px]">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${lane.state === "miss" ? "bg-stone-300" : "bg-emerald-500"}`} />
                  <span className="w-[6.5rem] shrink-0 font-mono text-[11px] font-bold uppercase tracking-wide text-stone-500">{lane.label}</span>
                  <span className="truncate text-stone-700">{lane.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(method || mapHref) && (
          <div className="mt-5 flex items-center justify-between gap-3 border-t border-stone-900/[0.06] pt-4">
            {method ? <span className="font-mono text-[11px] font-bold text-stone-400">via {method}</span> : <span />}
            {mapHref && (
              <Link href={mapHref} target="_blank" className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-4 py-2 text-[13px] font-bold text-surface transition hover:bg-stone-700">
                Open in Maps
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
