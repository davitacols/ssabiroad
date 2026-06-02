"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Activity,
  ArrowRight,
  BookOpen,
  Braces,
  Copy,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  MapPinned,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface RawApiKey {
  id: string
  name: string
  key: string
  createdAt: string
  lastUsed?: string | null
  requests: number
  limit: number
}

interface ApiKeyView {
  id: string
  name: string
  key: string
  createdLabel: string
  lastUsedLabel: string
  requests: number
  limit: number
}

type Language = "curl" | "javascript" | "python"
type BannerState = {
  type: "success" | "error" | "info"
  message: string
} | null

const API_ENDPOINT = "https://pic2nav.com/api/location-recognition-v2"

const codeSnippets: Record<Language, { label: string; code: string }> = {
  curl: {
    label: "cURL",
    code: `curl -X POST ${API_ENDPOINT} \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -F "image=@photo.jpg"`,
  },
  javascript: {
    label: "JavaScript",
    code: `const formData = new FormData();
formData.append("image", file);

const response = await fetch("${API_ENDPOINT}", {
  method: "POST",
  headers: {
    Authorization: "Bearer YOUR_API_KEY",
  },
  body: formData,
});

const data = await response.json();`,
  },
  python: {
    label: "Python",
    code: `import requests

headers = {"Authorization": "Bearer YOUR_API_KEY"}
files = {"image": open("photo.jpg", "rb")}

response = requests.post(
    "${API_ENDPOINT}",
    headers=headers,
    files=files,
)

data = response.json()`,
  },
}

const docLinks = [
  {
    title: "API reference",
    description: "Endpoints, payload shape, and response fields.",
    href: "/api-doc",
  },
  {
    title: "Authentication",
    description: "How keys are issued and how to secure requests.",
    href: "/docs",
  },
  {
    title: "Research context",
    description: "Read how the product and geolocation stack fit together.",
    href: "/research",
  },
]

const workflowStages = [
  {
    icon: KeyRound,
    title: "Issue a key for the environment you control",
    text: "Keep production, staging, and experiments separate so usage remains attributable and keys are easy to rotate later.",
  },
  {
    icon: MapPinned,
    title: "Call the same route used by the product workflow",
    text: "The API follows the live recognition stack: direct evidence first, then retrieval, scene reasoning, and route-side validation.",
  },
  {
    icon: ShieldCheck,
    title: "Handle confidence-aware output instead of guessing",
    text: "The response is designed to fail closed when evidence is weak, so your integration can decide how to escalate or ask for another image.",
  },
]

const responseHighlights = [
  "Structured coordinates, address context, method provenance, and enrichment fields in one response.",
  "The same production workflow surfaced in the camera demo, not a separate toy endpoint.",
  "A system that can connect future feedback and training rather than a one-off model call with no memory.",
]

// Plans mirror what the quota layer in lib/api-usage.ts actually enforces:
// 5 free scans/day with no key, 10,000 requests/month per issued key, custom above that.
const plans: {
  name: string
  quota: string
  quotaUnit: string
  blurb: string
  features: string[]
  cta: { label: string; href: string }
  highlight: boolean
}[] = [
  {
    name: "Free",
    quota: "5",
    quotaUnit: "scans / day",
    blurb: "No account, no key. The full pipeline — not a trimmed demo.",
    features: [
      "Calibrated confidence on every result",
      "Evidence panel: EXIF, OCR, retrieval, validation",
      "Abstains instead of guessing when evidence is thin",
    ],
    cta: { label: "Try the scanner", href: "/camera" },
    highlight: false,
  },
  {
    name: "Developer",
    quota: "10,000",
    quotaUnit: "requests / month",
    blurb: "Free with an account. One key per environment, called over REST.",
    features: [
      "Everything in Free",
      "REST API authenticated with your own keys",
      "Usage dashboard and per-key request limits",
      "Method provenance returned on every call",
    ],
    cta: { label: "Create a key", href: "/signup" },
    highlight: true,
  },
  {
    name: "Scale",
    quota: "Custom",
    quotaUnit: "high volume",
    blurb: "Raised limits, dedicated support, and the feedback-and-training loop.",
    features: [
      "Raised rate limits across keys",
      "Priority support",
      "Feedback and retraining loop",
    ],
    cta: { label: "Talk to us", href: "mailto:support@pic2nav.com" },
    highlight: false,
  },
]

function decodeJwtUserId(token: string): string | null {
  try {
    const payload = token.split(".")[1]
    if (!payload) return null
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/")
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=")
    const decoded = JSON.parse(atob(padded))
    return decoded.userId ?? null
  } catch {
    return null
  }
}

function getUserIdFromCookie(): string | null {
  if (typeof document === "undefined") return null
  const token = document.cookie
    .split("; ")
    .find((row) => row.startsWith("token="))
    ?.split("=")[1]
  if (!token) return null
  return decodeJwtUserId(token)
}

function formatApiKey(apiKey: RawApiKey): ApiKeyView {
  return {
    id: apiKey.id,
    name: apiKey.name,
    key: apiKey.key,
    createdLabel: new Date(apiKey.createdAt).toLocaleDateString(),
    lastUsedLabel: apiKey.lastUsed ? new Date(apiKey.lastUsed).toLocaleString() : "Never",
    requests: apiKey.requests,
    limit: apiKey.limit,
  }
}

function maskApiKey(key: string) {
  if (key.length <= 16) return key
  return `${key.slice(0, 10)}••••••••••${key.slice(-6)}`
}

export default function ApiAccessPage() {
  const [apiKeys, setApiKeys] = useState<ApiKeyView[]>([])
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({})
  const [newKeyName, setNewKeyName] = useState("")
  const [activeLanguage, setActiveLanguage] = useState<Language>("curl")
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [banner, setBanner] = useState<BannerState>(null)
  const [isAuthed, setIsAuthed] = useState(false)

  const totalRequests = useMemo(
    () => apiKeys.reduce((sum, apiKey) => sum + apiKey.requests, 0),
    [apiKeys]
  )

  const totalCapacity = useMemo(
    () => apiKeys.reduce((sum, apiKey) => sum + apiKey.limit, 0),
    [apiKeys]
  )

  const usageRate = useMemo(() => {
    if (!totalCapacity) return 0
    return Math.min(100, (totalRequests / totalCapacity) * 100)
  }, [totalCapacity, totalRequests])

  useEffect(() => {
    const userId = getUserIdFromCookie()
    if (!userId) {
      // Guests can still see plans + docs; only key management is gated.
      setIsAuthed(false)
      setIsLoading(false)
      return
    }

    setIsAuthed(true)
    void fetchApiKeys(userId)
  }, [])

  async function fetchApiKeys(userId: string) {
    setIsLoading(true)
    setBanner(null)

    try {
      const response = await fetch("/api/api-keys", {
        headers: { "x-user-id": userId },
      })

      if (response.status === 404) {
        setBanner({ type: "error", message: "User account was not found. Please sign up first." })
        window.location.assign("/signup")
        return
      }

      if (!response.ok) {
        setBanner({ type: "error", message: "Failed to load API keys." })
        return
      }

      const data: RawApiKey[] = await response.json()
      setApiKeys(data.map(formatApiKey))
    } catch {
      setBanner({ type: "error", message: "Unable to load API keys right now." })
    } finally {
      setIsLoading(false)
    }
  }

  async function handleCreateApiKey() {
    const trimmedName = newKeyName.trim()
    if (!trimmedName) {
      setBanner({ type: "error", message: "Enter a name before creating a key." })
      return
    }

    const userId = getUserIdFromCookie()
    if (!userId) {
      window.location.assign("/login")
      return
    }

    setIsCreating(true)
    setBanner(null)

    try {
      const response = await fetch("/api/api-keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": userId,
        },
        body: JSON.stringify({ name: trimmedName }),
      })

      if (response.status === 404) {
        setBanner({ type: "error", message: "User account was not found. Please sign up first." })
        window.location.assign("/signup")
        return
      }

      const payload = await response.json()

      if (!response.ok) {
        setBanner({ type: "error", message: payload.error || "Failed to create API key." })
        return
      }

      setBanner({ type: "success", message: `API key "${trimmedName}" created.` })
      setNewKeyName("")
      await fetchApiKeys(userId)
    } catch {
      setBanner({ type: "error", message: "Unable to create API key right now." })
    } finally {
      setIsCreating(false)
    }
  }

  async function handleDeleteApiKey(id: string) {
    const confirmed = window.confirm("Delete this API key?")
    if (!confirmed) return

    const userId = getUserIdFromCookie()
    if (!userId) {
      window.location.assign("/login")
      return
    }

    setPendingDeleteId(id)
    setBanner(null)

    try {
      const response = await fetch(`/api/api-keys?id=${id}`, {
        method: "DELETE",
        headers: { "x-user-id": userId },
      })

      if (!response.ok) {
        setBanner({ type: "error", message: "Failed to delete API key." })
        return
      }

      setBanner({ type: "success", message: "API key deleted." })
      await fetchApiKeys(userId)
    } catch {
      setBanner({ type: "error", message: "Unable to delete API key right now." })
    } finally {
      setPendingDeleteId(null)
    }
  }

  async function copyToClipboard(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      setBanner({ type: "success", message: `${label} copied to clipboard.` })
    } catch {
      setBanner({ type: "error", message: `Couldn't copy ${label.toLowerCase()}.` })
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9fa]" style={{ color: "#1c1917" }}>
      <nav className="sticky top-0 z-50 border-b border-stone-900/8 bg-[#f8f9fa]/92 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <img src="/pic2nav.png" alt="Pic2Nav" className="h-10 w-auto sm:h-11" />
            <div className="hidden sm:block">
              <p className="text-[11px] uppercase tracking-[0.28em]" style={{ color: "#57534e" }}>
                Pic2Nav
              </p>
              <p className="text-sm font-medium" style={{ color: "#1c1917" }}>
                API Access
              </p>
            </div>
          </Link>

          <div className="hidden items-center gap-8 text-sm lg:flex" style={{ color: "#57534e" }}>
            <Link href="/research" className="font-medium transition hover:text-stone-950">
              Research
            </Link>
            <Link href="/api-doc" className="font-medium transition hover:text-stone-950">
              Docs
            </Link>
            <Link href="/publications" className="font-medium transition hover:text-stone-950">
              Publications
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
        <section className="mx-auto max-w-7xl px-4 pb-16 pt-14 sm:px-6 sm:pb-20 sm:pt-20">
          <div className="grid gap-10 lg:grid-cols-[1.06fr_0.94fr]">
            <div className="max-w-3xl rounded-[2rem] border border-stone-900/8 bg-white p-6  sm:p-8">
              <p className="text-xs uppercase tracking-[0.32em]" style={{ color: "#57534e" }}>
                Developer access
              </p>
              <h1
                className="mt-6 text-balance text-5xl font-semibold leading-[0.95] tracking-[-0.04em] sm:text-6xl lg:text-7xl"
                style={{ color: "#1c1917" }}
              >
                Build on the same geolocation workflow that powers the product.
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-8 sm:text-xl" style={{ color: "#57534e" }}>
                Generate and manage API keys, inspect usage, and integrate the photo geolocation
                pipeline into your own applications with a clearer request path and a confidence-aware
                response model.
              </p>

              <div className="mt-10 flex flex-col gap-3 sm:flex-row">
                <Button
                  className="group rounded-full !bg-stone-950 px-6 py-6 text-base !text-white hover:!bg-stone-800"
                  asChild
                >
                  <Link href="/api-doc">
                    Read the docs
                    <ArrowRight className="ml-2 h-4 w-4 transition group-hover:translate-x-1" />
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  className="rounded-full !border-stone-400 !bg-white px-6 py-6 text-base !text-stone-950 hover:!border-stone-900 hover:!bg-stone-50"
                  asChild
                >
                  <Link href="/camera">Test the live workflow</Link>
                </Button>
              </div>
            </div>

            <div className="rounded-[2rem] border border-stone-900/8 bg-white p-6  sm:p-8">
              <p className="text-[11px] uppercase tracking-[0.28em]" style={{ color: "#57534e" }}>
                Usage snapshot
              </p>
              <h2 className="mt-3 text-3xl font-medium tracking-[-0.03em]" style={{ color: "#1c1917" }}>
                One surface for access, usage, and request readiness.
              </h2>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                <div className="rounded-[1.4rem] border border-stone-900/8 bg-[#f8f9fa] p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-900/10 text-stone-900">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold font-mono" style={{ color: "#1c1917" }}>{apiKeys.length}</p>
                      <p className="text-sm" style={{ color: "#57534e" }}>active API keys</p>
                    </div>
                  </div>
                </div>
                <div className="rounded-[1.4rem] border border-stone-900/8 bg-[#f8f9fa] p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-900/10 text-stone-900">
                      <Activity className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold font-mono" style={{ color: "#1c1917" }}>{totalRequests.toLocaleString()}</p>
                      <p className="text-sm" style={{ color: "#57534e" }}>total requests</p>
                    </div>
                  </div>
                </div>
                <div className="rounded-[1.4rem] border border-stone-900/8 bg-[#f8f9fa] p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-900/10 text-stone-900">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold font-mono text-stone-950">
                        {totalCapacity ? totalCapacity.toLocaleString() : "10,000"}
                      </p>
                      <p className="text-sm" style={{ color: "#57534e" }}>combined monthly capacity</p>
                    </div>
                  </div>
                </div>
                <div className="rounded-[1.4rem] border border-stone-900/8 bg-[#f8f9fa] p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-900/10 text-stone-900">
                      <Database className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold font-mono" style={{ color: "#1c1917" }}>{usageRate.toFixed(0)}%</p>
                      <p className="text-sm" style={{ color: "#57534e" }}>current usage rate</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 rounded-[1.4rem] border border-stone-900/8 bg-[#f8f9fa] p-5">
                <div className="flex items-center justify-between text-sm" style={{ color: "#57534e" }}>
                  <span>Capacity in use</span>
                  <span>{usageRate.toFixed(1)}%</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-200">
                  <div
                    className="h-full rounded-full bg-stone-950"
                    style={{ width: `${Math.max(usageRate, apiKeys.length ? 2 : 0)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-4 sm:px-6">
          <div className="rounded-[2rem] border border-stone-900/8 bg-white p-6  sm:p-10">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-clay-ink">
                Plans
              </p>
              <h2 className="mt-3 text-balance text-4xl font-bold tracking-[-0.03em] text-stone-900 sm:text-5xl">
                Start free. Scale when the evidence proves out.
              </h2>
              <p className="mt-4 text-lg leading-8 text-stone-600">
                The free tier runs the same pipeline as the API — calibrated confidence and a full
                evidence trail on every call. Add a key only when you need the volume.
              </p>
            </div>

            <div className="mt-10 grid gap-5 lg:grid-cols-3">
              {plans.map((plan) => (
                <div
                  key={plan.name}
                  className={`flex flex-col rounded-[1.6rem] border p-6 ${
                    plan.highlight
                      ? "border-clay bg-clay-soft/40 ring-1 ring-clay"
                      : "border-stone-900/10 bg-[#f8f9fa]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-lg font-bold text-stone-900">{plan.name}</p>
                    {plan.highlight ? (
                      <span className="rounded-full bg-clay px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-surface">
                        Most used
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-5 flex items-baseline gap-2">
                    <span className="font-mono text-4xl font-bold tracking-tight text-stone-900">
                      {plan.quota}
                    </span>
                    <span className="text-sm font-medium text-stone-500">{plan.quotaUnit}</span>
                  </div>

                  <p className="mt-3 text-sm leading-6 text-stone-600">{plan.blurb}</p>

                  <ul className="mt-5 space-y-2.5 border-t border-stone-900/[0.06] pt-5">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5 text-sm text-stone-700">
                        <svg
                          viewBox="0 0 24 24"
                          className="mt-0.5 h-4 w-4 shrink-0 text-clay"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M5 12.5l4.5 4.5L19 7" />
                        </svg>
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto pt-6">
                    <Link
                      href={plan.cta.href}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold transition ${
                        plan.highlight
                          ? "bg-stone-900 text-surface hover:bg-stone-700"
                          : "border border-stone-300 bg-white text-stone-900 hover:border-stone-900"
                      }`}
                    >
                      {plan.cta.label}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-6 text-sm text-stone-500">
              Hit the free limit in the scanner? You land right here. A free key lifts you to 10,000
              requests a month — no card required.
            </p>
          </div>
        </section>

        <section className="border-y border-stone-900/8 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
            {banner ? (
              <div
                className="mb-8 rounded-[1.4rem] border px-5 py-4 text-sm"
                style={
                  banner.type === "success"
                    ? {
                        borderColor: "#a7f3d0",
                        backgroundColor: "#ecfdf5",
                        color: "#065f46",
                      }
                    : banner.type === "error"
                      ? {
                          borderColor: "#fecaca",
                          backgroundColor: "#fef2f2",
                          color: "#991b1b",
                        }
                      : {
                          borderColor: "#cbd5e1",
                          backgroundColor: "#f8fafc",
                          color: "#1c1917",
                        }
                }
              >
                {banner.message}
              </div>
            ) : null}

            <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
              <div className="rounded-[1.9rem] border border-stone-900/8 bg-[#f8f9fa] p-6 sm:p-8">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.28em]" style={{ color: "#57534e" }}>
                      API keys
                    </p>
                    <h2 className="mt-3 text-3xl font-medium tracking-[-0.03em]" style={{ color: "#1c1917" }}>
                      Manage authentication and usage.
                    </h2>
                    <p className="mt-3 max-w-2xl text-base leading-7" style={{ color: "#57534e" }}>
                      Create separate keys for production, staging, or experiments. Keys are shown
                      here so they can move directly into your environment and deployment flow.
                    </p>
                  </div>
                  <div className="hidden h-11 w-11 items-center justify-center rounded-full border border-stone-900/10 text-stone-900 sm:flex">
                    <LockKeyhole className="h-5 w-5" />
                  </div>
                </div>

                {!isAuthed ? (
                  <div className="mt-6 flex flex-col gap-3 rounded-[1.3rem] border border-clay-line bg-clay-soft/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm font-medium text-clay-ink">
                      You&rsquo;re viewing as a guest. Sign in to create and manage API keys.
                    </p>
                    <Link
                      href="/login"
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-stone-900 px-4 py-2 text-sm font-bold text-surface transition hover:bg-stone-700"
                    >
                      Sign in
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                ) : null}

                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Input
                    placeholder="New key name, for example Production"
                    value={newKeyName}
                    onChange={(event) => setNewKeyName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !isCreating) {
                        void handleCreateApiKey()
                      }
                    }}
                    disabled={isCreating}
                    className="h-12 rounded-full !border-stone-300 !bg-white px-4 !text-stone-950 placeholder:!text-stone-500"
                  />
                  <Button
                    onClick={() => void handleCreateApiKey()}
                    disabled={isCreating}
                    className="rounded-full !bg-stone-950 px-5 !text-white hover:!bg-stone-800"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    {isCreating ? "Creating..." : "Create key"}
                  </Button>
                </div>

                <div className="mt-8 space-y-4">
                  {isLoading ? (
                    <div className="rounded-[1.5rem] border border-stone-900/8 bg-white p-6 text-sm" style={{ color: "#57534e" }}>
                      Loading your API keys...
                    </div>
                  ) : apiKeys.length > 0 ? (
                    apiKeys.map((apiKey) => {
                      const usagePercent = Math.min(100, (apiKey.requests / apiKey.limit) * 100)

                      return (
                        <div key={apiKey.id} className="rounded-[1.5rem] border border-stone-900/8 bg-white p-5">
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-lg font-medium" style={{ color: "#1c1917" }}>{apiKey.name}</p>
                              <p className="mt-1 text-sm" style={{ color: "#57534e" }}>Created {apiKey.createdLabel}</p>
                            </div>
                            <Button
                              variant="outline"
                              size="icon"
                              onClick={() => void handleDeleteApiKey(apiKey.id)}
                              disabled={pendingDeleteId === apiKey.id}
                              className="rounded-full !border-stone-300 !bg-white !text-stone-950 hover:!bg-stone-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>

                          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                            <code className="flex-1 overflow-x-auto rounded-[1rem] border border-stone-900/8 bg-[#f5f4f0] px-4 py-3 font-mono text-sm text-stone-900">
                              {visibleKeys[apiKey.id] ? apiKey.key : maskApiKey(apiKey.key)}
                            </code>
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                onClick={() =>
                                  setVisibleKeys((current) => ({
                                    ...current,
                                    [apiKey.id]: !current[apiKey.id],
                                  }))
                                }
                                className="rounded-full !border-stone-300 !bg-white !text-stone-950 hover:!bg-stone-50"
                              >
                                {visibleKeys[apiKey.id] ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </Button>
                              <Button
                                variant="outline"
                                onClick={() => void copyToClipboard(apiKey.key, "API key")}
                                className="rounded-full !border-stone-300 !bg-white !text-stone-950 hover:!bg-stone-50"
                              >
                                <Copy className="mr-2 h-4 w-4" />
                                Copy
                              </Button>
                            </div>
                          </div>

                          <div className="mt-4 flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                            <span style={{ color: "#57534e" }}>Last used: {apiKey.lastUsedLabel}</span>
                            <span className="font-medium" style={{ color: "#1c1917" }}>
                              {apiKey.requests.toLocaleString()} / {apiKey.limit.toLocaleString()}
                            </span>
                          </div>

                          <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-200">
                            <div
                              className="h-full rounded-full bg-stone-950"
                              style={{ width: `${Math.max(usagePercent, apiKey.requests ? 2 : 0)}%` }}
                            />
                          </div>
                        </div>
                      )
                    })
                  ) : (
                    <div className="rounded-[1.5rem] border border-dashed border-stone-300 bg-white p-8 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-stone-900/10 text-stone-900">
                        <KeyRound className="h-5 w-5" />
                      </div>
                      <p className="mt-4 text-lg font-medium" style={{ color: "#1c1917" }}>No API keys yet</p>
                      <p className="mt-2 text-sm leading-6" style={{ color: "#57534e" }}>
                        Create your first key to authenticate requests from your app, scripts, or
                        internal tools.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-6">
                <div className="rounded-[1.9rem] border border-stone-900/8 bg-white p-6 sm:p-8">
                  <p className="text-[11px] uppercase tracking-[0.28em]" style={{ color: "#57534e" }}>
                    Quick start
                  </p>
                  <h2 className="mt-3 text-3xl font-medium tracking-[-0.03em]" style={{ color: "#1c1917" }}>
                    Send an image and receive a structured geolocation result.
                  </h2>
                  <p className="mt-3 max-w-2xl text-base leading-7" style={{ color: "#57534e" }}>
                    This is the shortest path from key issuance to a working request. Use it to
                    validate auth, payload shape, and the live response contract before wiring the
                    rest of your product around it.
                  </p>

                  <div className="mt-6 rounded-[1.3rem] border border-stone-900/8 bg-[#f8f9fa] p-4">
                    <p className="text-xs uppercase tracking-[0.22em]" style={{ color: "#57534e" }}>
                      Endpoint
                    </p>
                    <code className="mt-2 block overflow-x-auto font-mono text-sm" style={{ color: "#1c1917" }}>
                      {API_ENDPOINT}
                    </code>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-2">
                    {(Object.keys(codeSnippets) as Language[]).map((language) => (
                      <button
                        key={language}
                        type="button"
                        onClick={() => setActiveLanguage(language)}
                        className={`rounded-full px-4 py-2 text-sm transition ${
                          activeLanguage === language
                            ? "bg-stone-950 text-white"
                            : "border border-stone-300 bg-white text-stone-900 hover:bg-stone-50"
                        }`}
                      >
                        {codeSnippets[language].label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 overflow-hidden rounded-[1.4rem] border border-stone-900/8 bg-stone-950">
                    <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                      <div className="flex items-center gap-2 text-sm text-stone-200">
                        <Braces className="h-4 w-4" />
                        {codeSnippets[activeLanguage].label}
                      </div>
                      <Button
                        variant="outline"
                        onClick={() => void copyToClipboard(codeSnippets[activeLanguage].code, `${codeSnippets[activeLanguage].label} snippet`)}
                        className="rounded-full !border-white/20 !bg-white/5 !text-white hover:!bg-white hover:!text-stone-950"
                      >
                        <Copy className="mr-2 h-4 w-4" />
                        Copy
                      </Button>
                    </div>
                    <pre className="overflow-x-auto px-4 py-4 font-mono text-sm leading-7 text-stone-100">
                      <code>{codeSnippets[activeLanguage].code}</code>
                    </pre>
                  </div>
                </div>

                <div className="rounded-[1.9rem] border border-stone-900/8 bg-white p-6 sm:p-8">
                  <p className="text-[11px] uppercase tracking-[0.28em]" style={{ color: "#57534e" }}>
                    Request flow
                  </p>
                  <div className="mt-5 space-y-4">
                    {workflowStages.map((stage) => (
                      <div key={stage.title} className="flex gap-4 rounded-[1.3rem] border border-stone-900/8 bg-[#f8f9fa] p-4">
                        <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-950 text-white">
                          <stage.icon className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-base font-medium" style={{ color: "#1c1917" }}>
                            {stage.title}
                          </p>
                          <p className="mt-1 text-sm leading-7" style={{ color: "#57534e" }}>
                            {stage.text}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-[1.9rem] border border-stone-900/8 bg-white p-6 sm:p-8">
                  <p className="text-[11px] uppercase tracking-[0.28em]" style={{ color: "#57534e" }}>
                    Documentation
                  </p>
                  <div className="mt-5 space-y-3">
                    {docLinks.map((link) => (
                      <Link
                        key={link.title}
                        href={link.href}
                        className="block rounded-[1.3rem] border border-stone-900/8 bg-[#f8f9fa] p-4 transition hover:border-stone-900/18"
                      >
                        <p className="text-base font-medium" style={{ color: "#1c1917" }}>{link.title}</p>
                        <p className="mt-1 text-sm leading-6" style={{ color: "#57534e" }}>{link.description}</p>
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="rounded-[1.9rem] border border-stone-900/8 bg-[#f8f9fa] p-6 sm:p-8">
                  <p className="text-[11px] uppercase tracking-[0.28em]" style={{ color: "#57534e" }}>
                    What you get
                  </p>
                  <div className="mt-5 space-y-4">
                    {responseHighlights.map((item, index) => (
                      <div key={item} className="flex gap-3">
                        <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-950 text-white">
                          {index === 0 ? (
                            <MapPinned className="h-4 w-4" />
                          ) : index === 1 ? (
                            <ShieldCheck className="h-4 w-4" />
                          ) : (
                            <BookOpen className="h-4 w-4" />
                          )}
                        </div>
                        <p className="text-sm leading-7" style={{ color: "#57534e" }}>
                          {item}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
