import { ImageResponse } from "next/og"
import { prisma } from "@/lib/prisma-client"

export const runtime = "nodejs"
export const alt = "Pic2Nav located result"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

const INK = "#1c1917"
const CLAY = "#1B4DFF"
const CLAY_INK = "#1B4DFF"

function methodLabel(method: string): string {
  const m = (method || "").toLowerCase()
  if (m.includes("exif") || m.includes("gps")) return "metadata recovery"
  if (m.includes("landmark")) return "landmark resolution"
  if (m.includes("claude")) return "claude validation"
  if (m.includes("vision")) return "vision detection"
  if (m.includes("navisense")) return "navisense retrieval"
  if (m.includes("address")) return "address validation"
  return method ? method.replace(/-/g, " ") : "hybrid analysis"
}

function tone(c: number): { color: string; label: string } {
  if (c >= 0.9) return { color: "#10b981", label: "Exact match" }
  if (c >= 0.7) return { color: "#84cc16", label: "Strong lead" }
  if (c >= 0.5) return { color: "#f59e0b", label: "Approximate" }
  return { color: CLAY, label: "Needs review" }
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  let r:
    | { businessName: string | null; detectedAddress: string | null; latitude: number; longitude: number; confidence: number; method: string }
    | null = null
  try {
    r = await prisma.location_recognitions.findUnique({
      where: { id },
      select: { businessName: true, detectedAddress: true, latitude: true, longitude: true, confidence: true, method: true },
    })
  } catch {
    // DB unreachable — fall through to the generic card.
  }

  const rawName = r?.businessName || r?.detectedAddress || "Find where any photo was taken."
  const name = rawName.length > 42 ? `${rawName.slice(0, 40).trimEnd()}…` : rawName
  const address = r?.detectedAddress && r.detectedAddress !== r?.businessName ? r.detectedAddress : ""
  const conf = typeof r?.confidence === "number" ? r.confidence : null
  const pct = conf !== null ? Math.round(conf * 100) : null
  const coords = r ? `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}` : "pic2nav.com"
  const via = r ? methodLabel(r.method) : ""
  const t = tone(conf ?? 0)

  // Ring geometry
  const ringR = 158
  const circ = 2 * Math.PI * ringR
  const dash = conf !== null ? circ * conf : 0

  return new ImageResponse(
    (
      <div style={{ height: "100%", width: "100%", display: "flex", background: "#f8f9fa" }}>
        {/* Left column — the facts */}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "740px", padding: "64px" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <div style={{ width: "16px", height: "16px", borderRadius: "9999px", background: CLAY, marginRight: "14px" }} />
              <div style={{ fontSize: "26px", fontWeight: 700, letterSpacing: "6px", color: CLAY_INK }}>PIC2NAV · LOCATED</div>
            </div>
            <div style={{ marginTop: "30px", fontSize: "76px", fontWeight: 800, color: INK, lineHeight: 1.04 }}>{name}</div>
            {address ? <div style={{ marginTop: "18px", fontSize: "30px", color: "#57534e" }}>{address}</div> : null}
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            {via ? <div style={{ fontSize: "27px", color: "#78716c" }}>{`via ${via}`}</div> : null}
            <div style={{ display: "flex", alignItems: "center", marginTop: "10px" }}>
              <div style={{ fontSize: "28px", fontWeight: 700, color: INK }}>Evidence, not guesses.</div>
              <div style={{ fontSize: "24px", color: "#a8a29e", marginLeft: "16px" }}>{coords}</div>
            </div>
          </div>
        </div>

        {/* Right column — the confidence ring (the signature element) */}
        <div style={{ display: "flex", width: "460px", alignItems: "center", justifyContent: "center", position: "relative" }}>
          <svg width="360" height="360" viewBox="0 0 360 360">
            <circle cx="180" cy="180" r={ringR} fill="none" stroke="#CBD6FF" strokeWidth="22" />
            {conf !== null ? (
              <circle
                cx="180"
                cy="180"
                r={ringR}
                fill="none"
                stroke={t.color}
                strokeWidth="22"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${circ}`}
                transform="rotate(-90 180 180)"
              />
            ) : null}
          </svg>
          <div style={{ position: "absolute", display: "flex", flexDirection: "column", alignItems: "center" }}>
            {pct !== null ? (
              <>
                <div style={{ display: "flex", alignItems: "flex-start" }}>
                  <div style={{ fontSize: "116px", fontWeight: 800, color: INK, lineHeight: 1 }}>{pct}</div>
                  <div style={{ fontSize: "44px", fontWeight: 800, color: INK, marginTop: "14px" }}>%</div>
                </div>
                <div style={{ fontSize: "26px", fontWeight: 700, color: t.color, marginTop: "6px" }}>{t.label}</div>
              </>
            ) : (
              <div style={{ fontSize: "32px", fontWeight: 700, color: CLAY_INK, textAlign: "center", width: "300px" }}>Try it free</div>
            )}
          </div>
        </div>
      </div>
    ),
    { ...size },
  )
}
