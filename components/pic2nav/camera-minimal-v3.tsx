"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react"
import {
  Camera,
  CloudSun,
  Crosshair,
  ExternalLink,
  Globe2,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Navigation,
  RotateCcw,
  Route,
  Search,
  Share2,
  Sparkles,
  Upload,
  X,
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { ResultFeedback } from "@/components/result-feedback"
import { EvidencePanel, type EvidenceLane } from "@/components/ui/evidence-panel"

interface Location {
  latitude: number
  longitude: number
}

interface NearbyPlace {
  name: string
  type: string
  distance: number
}

interface Suggestion {
  place_id: string
  description: string
}

interface RecognitionResult {
  success: boolean
  name?: string
  address?: string
  location?: Location
  confidence?: number
  method?: string
  error?: string
  nearbyPlaces?: NearbyPlace[]
  weather?: {
    temperature?: number
    humidity?: number
    condition?: string
  }
  recognitionId?: string
}

interface QuotaInfo {
  message: string
  limit?: number
  used?: number
  resetAt?: string
  requiresApiKey: boolean
}

function formatResetAt(resetAt?: string) {
  if (!resetAt) return "in 24 hours"
  const when = new Date(resetAt)
  if (Number.isNaN(when.getTime())) return "in 24 hours"
  return when.toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })
}

const scanTips = [
  {
    icon: ImageIcon,
    title: "Readable text helps most",
    text: "Signs, addresses, and phone numbers give OCR and geocoding a strong anchor.",
  },
  {
    icon: Navigation,
    title: "Keep some context",
    text: "A slightly wider frame helps the route read the building and the clue together.",
  },
  {
    icon: Globe2,
    title: "Search if you already know part of it",
    text: "Manual verification beats repeating weak scans when you have a likely place.",
  },
] as const

function getMethodLabel(method?: string) {
  if (!method) return "Hybrid route analysis"
  const normalized = method.toLowerCase()
  if (normalized.includes("exif") || normalized.includes("gps")) return "Metadata recovery"
  if (normalized.includes("landmark")) return "Landmark resolution"
  if (normalized.includes("claude")) return "Claude-assisted validation"
  if (normalized.includes("vision")) return "Vision-led detection"
  if (normalized.includes("navisense")) return "NaviSense retrieval"
  if (normalized.includes("address")) return "Address validation"
  return method.replace(/-/g, " ")
}

// Derive the evidence trail from the result's method + available fields. (A
// structured trail from the API is future work; this reflects which lanes fired.)
function buildEvidenceLanes(result: RecognitionResult): EvidenceLane[] {
  const method = (result.method || "").toLowerCase()
  const hasGps = method.includes("gps") || method.includes("exif")
  const hasOcr = method.includes("address") || method.includes("ocr") || method.includes("vision") || method.includes("claude") || method.includes("text")
  const hasRetrieval = method.includes("navisense") || method.includes("exact") || method.includes("similar") || method.includes("architectural") || method.includes("landmark")
  return [
    { label: "EXIF", detail: hasGps ? "GPS recovered from metadata" : "No embedded GPS", state: hasGps ? "hit" : "miss" },
    { label: "OCR", detail: hasOcr ? (result.address || "Text and signage read") : "No readable text", state: hasOcr ? "hit" : "miss" },
    { label: "Retrieval", detail: hasRetrieval ? "Matched against place memory" : "Not needed", state: hasRetrieval ? "hit" : "miss" },
    { label: "Validation", detail: result.location ? "Coordinate within bounds" : "No coordinate", state: result.location ? "hit" : "miss" },
  ]
}

// Live scan feedback — the evidence trail filling lane by lane while the pipeline
// runs, so the loading state previews the result surface instead of a bare spinner.
const SCAN_LANES = [
  { label: "EXIF", detail: "Reading metadata" },
  { label: "OCR", detail: "Reading signage & text" },
  { label: "Retrieval", detail: "Matching place memory" },
  { label: "Validation", detail: "Checking coordinates" },
] as const

function ScanningPanel({ image }: { image?: string | null }) {
  return (
    <div className="overflow-hidden rounded-[1.6rem] border border-stone-900/10 bg-white">
      {image && (
        <div className="relative aspect-[16/10] overflow-hidden">
          <img src={image} alt="Analyzing scene" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-stone-950/35" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1/3 animate-scan-sweep bg-[linear-gradient(180deg,rgba(204,120,92,0)_0%,rgba(204,120,92,0.35)_70%,rgba(204,120,92,0.85)_100%)]" />
          <div className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1 backdrop-blur">
            <span className="h-1.5 w-1.5 animate-ping rounded-full bg-clay" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-wide text-stone-700">Reading evidence</span>
          </div>
        </div>
      )}
      <div className="p-6">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-stone-400">Evidence</p>
        <ul className="mt-3 space-y-2.5">
          {SCAN_LANES.map((lane, i) => (
            <li key={lane.label} className="flex items-center gap-3 text-[13px]">
              <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-clay" style={{ animationDelay: `${i * 0.35}s` }} />
              <span className="w-[6.5rem] shrink-0 font-mono text-[11px] font-bold uppercase tracking-wide text-stone-500">{lane.label}</span>
              <span className="text-stone-400">{lane.detail}</span>
              <span className="ml-auto h-1.5 w-16 overflow-hidden rounded-full bg-stone-100">
                <span className="block h-full w-1/2 animate-scan-load rounded-full bg-clay/70" style={{ animationDelay: `${i * 0.35}s` }} />
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-5 border-t border-stone-900/[0.06] pt-4 font-mono text-[11px] text-stone-400">
          Working through the evidence trail &mdash; Pic2Nav abstains if it can&rsquo;t place this.
        </p>
      </div>
    </div>
  )
}

export function CameraMinimalV3() {
  const [isProcessing, setIsProcessing] = useState(false)
  const [result, setResult] = useState<RecognitionResult | null>(null)
  const [quota, setQuota] = useState<QuotaInfo | null>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [isStartingCamera, setIsStartingCamera] = useState(false)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [isDragging, setIsDragging] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const previewUrlRef = useRef<string | null>(null)
  const { toast } = useToast()

  const resetWorkspace = useCallback(() => {
    setResult(null)
    setQuota(null)
    setPreviewImage((current) => {
      if (current?.startsWith("blob:")) URL.revokeObjectURL(current)
      return null
    })
    previewUrlRef.current = null
    setSearchQuery("")
    setSuggestions([])
    setShowSuggestions(false)
  }, [])

  const stopCamera = useCallback(() => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream
      stream.getTracks().forEach((track) => track.stop())
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
    setIsStartingCamera(false)
  }, [])

  useEffect(() => stopCamera, [stopCamera])

  useEffect(() => {
    return () => {
      if (previewUrlRef.current?.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrlRef.current)
      }
    }
  }, [])

  const processImage = useCallback(async (file: File) => {
    setIsProcessing(true)
    setResult(null)
    setQuota(null)
    try {
      const formData = new FormData()
      formData.append("image", file)
      const response = await fetch("/api/location-recognition-v2", { method: "POST", body: formData })

      // Usage limit reached (free daily cap) or an API key is required to continue.
      // Surface an upgrade prompt instead of a generic failure.
      if (response.status === 429 || response.status === 402) {
        const info = await response.json().catch(() => ({} as Record<string, unknown>))
        const limitHeader = Number(response.headers.get("X-RateLimit-Limit"))
        const usedHeader = Number(response.headers.get("X-RateLimit-Used"))
        setQuota({
          message: typeof info?.error === "string" ? info.error : "You've reached your free usage limit.",
          limit: Number.isFinite(limitHeader) ? limitHeader : undefined,
          used: Number.isFinite(usedHeader) ? usedHeader : undefined,
          resetAt: typeof info?.resetAt === "string" ? info.resetAt : undefined,
          requiresApiKey: response.status === 402,
        })
        toast({
          title: response.status === 402 ? "API key required" : "Free limit reached",
          description: typeof info?.error === "string" ? info.error : "Upgrade to keep recognizing locations.",
          variant: "destructive",
        })
        return
      }

      if (!response.ok) throw new Error(`API error: ${response.status}`)
      const data = (await response.json()) as RecognitionResult
      setResult(data)
      if (data.success && data.location) {
        toast({ title: "Recognition complete", description: data.name || data.address || "Location identified" })
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Recognition failed"
      setResult({ success: false, error: errorMessage })
      toast({ title: "Recognition failed", description: errorMessage, variant: "destructive" })
    } finally {
      setIsProcessing(false)
    }
  }, [toast])

  const handleFileSelect = useCallback((file: File) => {
    if (!file) return
    setPreviewImage((current) => {
      if (current?.startsWith("blob:")) URL.revokeObjectURL(current)
      return current
    })
    const nextUrl = URL.createObjectURL(file)
    previewUrlRef.current = nextUrl
    setPreviewImage(nextUrl)
    processImage(file)
  }, [processImage])

  const handleDrop = useCallback((event: DragEvent) => {
    event.preventDefault()
    setIsDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file && file.type.startsWith("image/")) handleFileSelect(file)
  }, [handleFileSelect])

  const startCamera = useCallback(async () => {
    setIsStartingCamera(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setCameraActive(true)
    } catch {
      toast({ title: "Camera unavailable", description: "We could not access your camera on this device.", variant: "destructive" })
      stopCamera()
    } finally {
      setIsStartingCamera(false)
    }
  }, [stopCamera, toast])

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return
    const video = videoRef.current
    const canvas = canvasRef.current
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext("2d")
    if (!context) return
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => {
      if (!blob) return
      handleFileSelect(new File([blob], `capture-${Date.now()}.jpg`, { type: "image/jpeg" }))
      stopCamera()
    }, "image/jpeg", 0.95)
  }, [handleFileSelect, stopCamera])

  const fetchSuggestions = useCallback(async (input: string) => {
    if (!input.trim() || input.length < 3) {
      setSuggestions([])
      setShowSuggestions(false)
      return
    }
    try {
      const response = await fetch(`/api/places-autocomplete?input=${encodeURIComponent(input)}`)
      const data = await response.json()
      const nextSuggestions = (data.predictions || []) as Suggestion[]
      setSuggestions(nextSuggestions.slice(0, 5))
      setShowSuggestions(nextSuggestions.length > 0)
    } catch (error) {
      console.error("Autocomplete error:", error)
      setSuggestions([])
      setShowSuggestions(false)
    }
  }, [])

  const handleSearch = useCallback(async (query?: string) => {
    const searchText = (query || searchQuery).trim()
    if (!searchText) return
    setIsProcessing(true)
    setShowSuggestions(false)
    setQuota(null)
    try {
      const response = await fetch(`/api/geocode?address=${encodeURIComponent(searchText)}`)
      const data = await response.json()
      if (data.location && data.formatted_address) {
        setResult({
          success: true,
          name: data.formatted_address,
          address: data.formatted_address,
          location: { latitude: data.location.lat, longitude: data.location.lng },
          confidence: 1,
        })
        setPreviewImage((current) => {
          if (current?.startsWith("blob:")) URL.revokeObjectURL(current)
          return null
        })
        previewUrlRef.current = null
        toast({ title: "Location found", description: data.formatted_address })
      } else {
        toast({ title: "Location not found", description: data.error || "We could not resolve that search.", variant: "destructive" })
      }
    } catch {
      toast({ title: "Search failed", description: "There was a problem geocoding this location.", variant: "destructive" })
    } finally {
      setIsProcessing(false)
    }
  }, [searchQuery, toast])

  const handleShare = useCallback(async () => {
    const recognitionId = result?.recognitionId
    if (!recognitionId) return
    const url = `${window.location.origin}/r/${recognitionId}`
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: result?.name || "Pic2Nav result", url })
      } else {
        await navigator.clipboard.writeText(url)
        toast({ title: "Link copied", description: "Shareable result link copied to clipboard." })
      }
    } catch {
      // user dismissed the native share sheet — no-op
    }
  }, [result, toast])

  const methodLabel = getMethodLabel(result?.method)
  const confidenceValue = typeof result?.confidence === "number" ? `${Math.round(result.confidence * 100)}%` : "--"
  const hasResult = Boolean(result?.success && result.location)
  const hasError = Boolean(result && !result.success)

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f8f9fa] text-stone-900">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-10%,rgba(199,125,43,0.10),transparent_42%),linear-gradient(180deg,#fbfbf8,#f3f3ee)]" />
      </div>

      {/* Live camera capture overlay */}
      {cameraActive && (
        <div className="fixed inset-0 z-[80] bg-[#0c0a09] text-white">
          <video ref={videoRef} className="h-full w-full object-cover" autoPlay playsInline muted />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.7),transparent_24%,transparent_70%,rgba(0,0,0,0.85))]" />
          <div className="absolute left-0 right-0 top-0 flex items-center justify-between px-5 py-5 sm:px-8">
            <div>
              <p className="text-[0.65rem] uppercase tracking-[0.35em] text-white/60">Live capture</p>
              <p className="mt-1 text-base font-semibold sm:text-lg">Center the strongest clue</p>
            </div>
            <button onClick={stopCamera} aria-label="Close camera" className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/10 backdrop-blur">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
            <div className="relative aspect-square w-full max-w-md">
              <div className="absolute left-2 top-2 h-12 w-12 rounded-tl-xl border-l-[3px] border-t-[3px] border-white/90" />
              <div className="absolute right-2 top-2 h-12 w-12 rounded-tr-xl border-r-[3px] border-t-[3px] border-white/90" />
              <div className="absolute bottom-2 left-2 h-12 w-12 rounded-bl-xl border-b-[3px] border-l-[3px] border-white/90" />
              <div className="absolute bottom-2 right-2 h-12 w-12 rounded-br-xl border-b-[3px] border-r-[3px] border-white/90" />
            </div>
          </div>
          <div className="absolute bottom-0 left-0 right-0 px-5 pb-9 pt-6 sm:px-8">
            <div className="mx-auto flex max-w-md items-center justify-between">
              <div className="flex w-16 flex-col items-center gap-1 text-[0.7rem] text-white/70">
                <Crosshair className="h-4 w-4" />
                Center
              </div>
              <button onClick={capturePhoto} aria-label="Capture photo" className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-white ring-[6px] ring-white/30 transition active:scale-95">
                <span className="h-[3.75rem] w-[3.75rem] rounded-full bg-[#0f172a]" />
              </button>
              <div className="flex w-16 flex-col items-center gap-1 text-[0.7rem] text-white/70">
                <Camera className="h-4 w-4" />
                Capture
              </div>
            </div>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-50 border-b border-stone-900/5 bg-[#f8f9fa]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <img src="/pic2nav.png" alt="Pic2Nav" className="h-9 w-auto" />
            <span className="text-sm font-semibold tracking-tight text-stone-900">Scan</span>
          </Link>
          <button onClick={resetWorkspace} className="inline-flex items-center gap-2 rounded-full border border-stone-900/10 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-sm transition hover:bg-stone-50">
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-2xl px-4 pb-16 pt-5">
        {/* Scan stage — the focal lens */}
        <div
          onDragOver={(e) => { e.preventDefault(); if (!isDragging) setIsDragging(true) }}
          onDragLeave={(e) => { e.preventDefault(); setIsDragging(false) }}
          onDrop={handleDrop}
          className={`relative aspect-[4/5] w-full overflow-hidden rounded-[2rem] border bg-[#1c1917]  transition sm:aspect-[16/11] ${isDragging ? "border-clay ring-4 ring-clay/30" : "border-stone-900/10"}`}
        >
          {isDragging && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#1c1917]/85 backdrop-blur-sm">
              <Upload className="h-8 w-8 text-clay" />
              <p className="text-sm font-bold text-white">Drop image to scan</p>
            </div>
          )}
          {previewImage ? (
            <>
              <img src={previewImage} alt="Captured scene" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(28,25,23,0.15),rgba(28,25,23,0.0)_38%,rgba(28,25,23,0.82))]" />

              {isProcessing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-stone-950/45 backdrop-blur-[2px]">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-white/10">
                    <Loader2 className="h-7 w-7 animate-spin text-white" />
                  </div>
                  <p className="text-sm font-medium text-white/90">Reading signs, GPS, and map clues…</p>
                  <div className="h-1 w-44 overflow-hidden rounded-full bg-white/15">
                    <div className="h-full w-1/2 animate-pulse rounded-full bg-[#CBD6FF]" />
                  </div>
                </div>
              )}

              {hasResult && !isProcessing && (
                <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-2xl border border-white/15 bg-stone-950/55 px-4 py-3 backdrop-blur-xl">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-stone-950">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{result?.name || "Location found"}</p>
                    <p className="truncate text-xs text-white/65">{result?.address || "Address unavailable"}</p>
                  </div>
                  <div className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold text-white">{confidenceValue}</div>
                </div>
              )}
            </>
          ) : hasResult ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400 text-stone-950 shadow-lg">
                <MapPin className="h-7 w-7" />
              </div>
              <div>
                <p className="text-lg font-semibold text-white">{result?.name || "Location found"}</p>
                <p className="mt-1.5 max-w-xs text-sm leading-6 text-white/60">{result?.address || "Address unavailable"}</p>
              </div>
            </div>
          ) : (
            <div className="absolute inset-0">
              <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.5)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.5)_1px,transparent_1px)] [background-size:30px_30px]" />
              <div className="absolute left-5 top-5 h-10 w-10 rounded-tl-lg border-l-2 border-t-2 border-white/35" />
              <div className="absolute right-5 top-5 h-10 w-10 rounded-tr-lg border-r-2 border-t-2 border-white/35" />
              <div className="absolute bottom-5 left-5 h-10 w-10 rounded-bl-lg border-b-2 border-l-2 border-white/35" />
              <div className="absolute bottom-5 right-5 h-10 w-10 rounded-br-lg border-b-2 border-r-2 border-white/35" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/15 bg-white/5">
                  <Camera className="h-7 w-7 text-white/80" />
                </div>
                <div>
                  <p className="text-lg font-semibold text-white">Point at a place</p>
                  <p className="mt-1.5 max-w-xs text-sm leading-6 text-white/50">A storefront sign, street name, landmark, or building works best. Capture, upload, or search below.</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Primary actions */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            onClick={startCamera}
            disabled={isProcessing || isStartingCamera || cameraActive}
            className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-stone-950 px-6 py-4 text-[15px] font-bold text-white  transition active:scale-[0.99] disabled:opacity-60"
          >
            {isStartingCamera ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
            {isStartingCamera ? "Opening camera…" : "Capture with camera"}
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="inline-flex items-center justify-center gap-2.5 rounded-2xl border border-stone-900/10 bg-white px-6 py-4 text-[15px] font-bold text-stone-800 shadow-sm transition hover:border-stone-900/20 hover:bg-stone-50 disabled:opacity-50"
          >
            {isProcessing ? <Loader2 className="h-5 w-5 animate-spin text-clay" /> : <Upload className="h-5 w-5 text-clay" />}
            Upload a photo
          </button>
        </div>

        {/* Divider */}
        <div className="mt-4 flex items-center gap-3">
          <span className="h-px flex-1 bg-stone-900/10" />
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-stone-400">or search by name</span>
          <span className="h-px flex-1 bg-stone-900/10" />
        </div>

        {/* Search field */}
        <div className="relative mt-6">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search an address, business, or coordinates"
            value={searchQuery}
            onChange={(event) => {
              const nextValue = event.target.value
              setSearchQuery(nextValue)
              fetchSuggestions(nextValue)
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                handleSearch()
              }
            }}
            onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
            className="w-full rounded-2xl border border-stone-900/10 bg-white py-3.5 pl-11 pr-14 text-sm text-stone-900 shadow-sm outline-none transition placeholder:text-stone-400 focus:border-[#1B4DFF] focus:ring-2 focus:ring-[#CBD6FF]"
          />
          <button onClick={() => handleSearch()} disabled={isProcessing} aria-label="Run search" className="absolute right-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl bg-stone-950 text-white transition active:scale-95 disabled:opacity-50">
            {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          </button>
          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-stone-900/10 bg-white shadow-xl">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion.place_id}
                  onClick={() => {
                    setSearchQuery(suggestion.description)
                    setShowSuggestions(false)
                    handleSearch(suggestion.description)
                  }}
                  className="flex w-full items-start gap-3 border-b border-stone-100 px-4 py-3.5 text-left transition last:border-b-0 hover:bg-stone-50"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" />
                  <span className="text-sm leading-6 text-stone-700">{suggestion.description}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <p className="mt-4 flex items-center justify-center gap-2 text-center text-[12px] font-medium text-stone-500">
          <Crosshair className="h-3.5 w-3.5 text-clay" />
          We read GPS, signs, and landmarks &mdash; and abstain when the evidence is thin.
        </p>

        {/* Status / result area */}
        <div className="mt-6">
          {quota ? (
            <div className="rounded-[1.8rem] border border-amber-200 bg-[linear-gradient(180deg,#fffdf5,#ffffff)] p-6 ">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Sparkles className="h-7 w-7" />
              </div>
              <h2 className="mt-5 text-2xl font-black text-stone-900">{quota.requiresApiKey ? "An API key is required to continue" : "You've reached today's free limit"}</h2>
              <p className="mt-2 text-sm leading-6 text-stone-600">{quota.message}</p>
              {(typeof quota.limit === "number" || quota.resetAt) && (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {typeof quota.limit === "number" && (
                    <div className="rounded-2xl border border-amber-200 bg-white px-4 py-4">
                      <p className="text-[0.65rem] uppercase tracking-[0.22em] text-amber-600">Free usage</p>
                      <p className="mt-2 text-sm font-semibold text-stone-900">{typeof quota.used === "number" ? `${quota.used} of ${quota.limit}` : `${quota.limit}`} recognitions today</p>
                    </div>
                  )}
                  {quota.resetAt && (
                    <div className="rounded-2xl border border-amber-200 bg-white px-4 py-4">
                      <p className="text-[0.65rem] uppercase tracking-[0.22em] text-amber-600">Resets</p>
                      <p className="mt-2 text-sm font-semibold text-stone-900">{formatResetAt(quota.resetAt)}</p>
                    </div>
                  )}
                </div>
              )}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link href="/api-access" className="inline-flex items-center justify-center gap-2 rounded-full bg-stone-950 px-6 py-3 text-sm font-semibold text-white transition active:scale-95">
                  <Sparkles className="h-4 w-4" />
                  {quota.requiresApiKey ? "Get an API key" : "Upgrade for more"}
                </Link>
                <button type="button" onClick={() => setQuota(null)} className="inline-flex items-center justify-center rounded-full border border-stone-300 px-6 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50">Dismiss</button>
              </div>
            </div>
          ) : isProcessing ? (
            <ScanningPanel image={previewImage} />
          ) : hasResult && result?.location ? (
            <div className="space-y-4">
              {/* Evidence panel — the signature result surface */}
              <EvidencePanel
                name={result.name}
                address={result.address}
                lat={result.location.latitude}
                lng={result.location.longitude}
                confidence={typeof result.confidence === "number" ? result.confidence : 0}
                method={methodLabel}
                lanes={buildEvidenceLanes(result)}
              />

              {/* Map */}
              <div className="overflow-hidden rounded-[1.8rem] border border-stone-900/10 bg-white">
                <iframe
                  src={`https://www.google.com/maps?q=${result.location.latitude},${result.location.longitude}&output=embed`}
                  className="h-72 w-full border-0"
                  loading="lazy"
                  title="Recognition map"
                />
              </div>

              {/* Context layers */}
              {(result.weather || (result.nearbyPlaces && result.nearbyPlaces.length > 0)) && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {result.weather && (
                    <div className="rounded-[1.6rem] border border-stone-900/10 bg-[#eff8ff] p-5">
                      <div className="flex items-center gap-2 text-sm font-semibold text-stone-700">
                        <CloudSun className="h-4 w-4" />
                        Weather
                      </div>
                      <div className="mt-3 flex items-end justify-between gap-3">
                        <p className="text-3xl font-black text-stone-900">{typeof result.weather.temperature === "number" ? `${result.weather.temperature}°` : "--"}</p>
                        <div className="text-right text-xs text-stone-600">
                          <p>{result.weather.condition || "Condition unavailable"}</p>
                          <p>{typeof result.weather.humidity === "number" ? `Humidity ${result.weather.humidity}%` : "—"}</p>
                        </div>
                      </div>
                    </div>
                  )}
                  {result.nearbyPlaces && result.nearbyPlaces.length > 0 && (
                    <div className="rounded-[1.6rem] border border-stone-900/10 bg-[#f8fafc] p-5">
                      <div className="flex items-center gap-2 text-sm font-semibold text-stone-700">
                        <Route className="h-4 w-4" />
                        Nearby
                      </div>
                      <div className="mt-3 space-y-2">
                        {result.nearbyPlaces.slice(0, 3).map((place) => (
                          <div key={`${place.name}-${place.distance}`} className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-stone-900">{place.name}</p>
                              <p className="text-[0.65rem] uppercase tracking-[0.18em] text-stone-500">{place.type}</p>
                            </div>
                            <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">{place.distance}m</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Actions + feedback */}
              <div className="rounded-[1.8rem] border border-stone-900/10 bg-white p-5 ">
                <div className="grid gap-3 sm:grid-cols-2">
                  <button onClick={() => window.open(`https://www.google.com/maps/search/?api=1&query=${result.location?.latitude},${result.location?.longitude}`, "_blank")} className="inline-flex items-center justify-center gap-2 rounded-full bg-stone-950 px-5 py-3 text-sm font-semibold text-white transition active:scale-95">
                    <ExternalLink className="h-4 w-4" />
                    Open in Maps
                  </button>
                  <button onClick={resetWorkspace} className="inline-flex items-center justify-center gap-2 rounded-full border border-stone-900/10 bg-white px-5 py-3 text-sm font-semibold text-stone-900 transition hover:bg-stone-50">
                    <RotateCcw className="h-4 w-4" />
                    Scan another
                  </button>
                </div>
                {result.recognitionId && (
                  <button
                    onClick={handleShare}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border border-clay-line bg-clay-soft/50 px-5 py-3 text-sm font-bold text-clay-ink transition hover:bg-clay-soft"
                  >
                    <Share2 className="h-4 w-4" />
                    Share this result
                  </button>
                )}
                <div className="mt-3">
                  <ResultFeedback recognitionId={result.recognitionId} address={result.address} />
                </div>
              </div>
            </div>
          ) : hasError ? (
            <div className="rounded-[1.8rem] border border-stone-900/10 bg-white p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-stone-100 text-stone-500">
                    <Crosshair className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 text-xl font-bold text-stone-900">Not enough evidence to place this</h2>
                  <p className="mt-2 max-w-md text-sm leading-6 text-stone-600">{result?.error || "The image didn't carry a clear enough signal — and Pic2Nav abstains instead of guessing a coordinate it can't defend."}</p>
                </div>
                <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-stone-500">Abstained</span>
              </div>

              <div className="mt-5 border-t border-stone-900/[0.06] pt-4">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-stone-400">Evidence checked</p>
                <ul className="mt-3 space-y-2.5">
                  {buildEvidenceLanes(result || { success: false, confidence: 0, method: "" }).map((lane) => (
                    <li key={lane.label} className="flex items-center gap-3 text-[13px]">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${lane.state === "miss" ? "bg-stone-300" : "bg-emerald-500"}`} />
                      <span className="w-[6.5rem] shrink-0 font-mono text-[11px] font-bold uppercase tracking-wide text-stone-500">{lane.label}</span>
                      <span className="truncate text-stone-700">{lane.detail}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 grid gap-3 border-t border-stone-900/[0.06] pt-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-stone-900/10 bg-stone-50 px-4 py-4">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-clay-ink">Reframe</p>
                  <p className="mt-1.5 text-sm font-semibold text-stone-900">Center the strongest clue.</p>
                </div>
                <div className="rounded-2xl border border-stone-900/10 bg-stone-50 px-4 py-4">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-clay-ink">Add evidence</p>
                  <p className="mt-1.5 text-sm font-semibold text-stone-900">Include readable text or a landmark.</p>
                </div>
                <div className="rounded-2xl border border-stone-900/10 bg-stone-50 px-4 py-4">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-clay-ink">Search</p>
                  <p className="mt-1.5 text-sm font-semibold text-stone-900">Type the place if you know part of it.</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {scanTips.map((item) => (
                <div key={item.title} className="flex gap-3 rounded-2xl border border-stone-900/5 bg-white px-4 py-4 shadow-sm">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-stone-950 text-white">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-stone-900">{item.title}</p>
                    <p className="mt-0.5 text-sm leading-6 text-stone-600">{item.text}</p>
                  </div>
                </div>
              ))}
              <Link href="/" className="inline-flex items-center gap-1.5 px-1 pt-1 text-sm font-semibold text-stone-500 transition hover:text-stone-900">
                Back to homepage
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </main>

      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(event) => {
        const file = event.target.files?.[0]
        if (file) handleFileSelect(file)
        event.currentTarget.value = ""
      }} />
      <canvas ref={canvasRef} className="hidden" />
    </div>
  )
}
